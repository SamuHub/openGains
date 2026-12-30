from __future__ import annotations

import csv
import gzip
import re
import sqlite3
import tempfile
import unicodedata
import zipfile
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from pathlib import Path
from urllib.parse import urlparse

from sqlalchemy import create_engine, delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, sessionmaker

from src.entities.models import FoodCatalogItem, FoodImportBatch, FoodPortion

# OFF contains occasional long raw text fields (ingredients/marketing metadata).
# They are not persisted, but the streaming reader must be able to skip past them.
csv.field_size_limit(10_000_000)

OFF_SOURCE = "openfoodfacts"
USDA_SOURCE = "usda"
USDA_NUTRIENTS = {"1008": "calories", "1003": "protein", "1005": "carbohydrates", "1004": "fat", "1079": "fiber", "2000": "sugars"}
# Values from the official CSV export, deliberately limited to generic/reference
# foods rather than the large, overlapping US commercial-branded catalogue.
USDA_ALLOWED_TYPES = {"foundation_food", "sr_legacy_food"}
PORTION_UNITS = (
    (r"mililitros?|millilitres?|milliliters?|ml", "ml", "ml"),
    (r"litros?|litres?|liters?|l", "l", "l"),
    (r"cucharaditas?|teaspoons?|tsp", "teaspoon", "cucharadita"),
    (r"cucharadas?|tablespoons?|tbsp", "spoon", "cucharada"),
    (r"lonchas?|rebanadas?|slices?", "slice", "loncha"),
    (r"botellas?|bottles?", "bottle", "botella"),
    (r"paquetes?|envases?|contenedores?|packages?|packs?|containers?", "package", "envase"),
    (r"piezas?|unidades?|pieces?|units?", "unit", "unidad"),
    (r"raciones?|porciones?|servings?|portions?", "serving", "ración"),
)
INDIVIDUAL_PACKAGE_CATEGORY_TAGS = frozenset({
    "en:yogurts", "en:dairy-desserts", "en:custards", "en:puddings", "en:flans",
})
INDIVIDUAL_PACKAGE_NAME = re.compile(r"\b(?:yogur(?:t|ts|es)?|yoghurts?|natillas?|custard|pudding|flan(?:es)?|skyr)\b")


class SourceValidationError(ValueError):
    pass


@dataclass(frozen=True)
class SourcePaths:
    open_food_facts: Path | None = None
    usda: tuple[Path, ...] = ()


@dataclass
class ImportResult:
    inserted: int = 0
    updated: int = 0
    skipped: int = 0
    invalid: int = 0


def normalize_text(value: str) -> str:
    folded = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", folded.casefold())).strip()


def truncate(value: str | None, length: int) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value[:length] or None


def off_image_url(value: str | None) -> str | None:
    """Keep only OFF-hosted HTTPS thumbnails; images are optional UI metadata."""
    url = truncate(value, 2048)
    if not url:
        return None
    parsed = urlparse(url)
    return url if parsed.scheme == "https" and parsed.hostname == "images.openfoodfacts.org" else None


def as_decimal(value: str | None) -> Decimal | None:
    if value is None or not value.strip():
        return None
    try:
        number = Decimal(value.strip().replace(",", "."))
    except InvalidOperation:
        return None
    return number if number.is_finite() else None


def valid_nutrients(values: dict[str, Decimal | None]) -> bool:
    required = ("calories", "protein", "carbohydrates", "fat")
    if any(values.get(key) is None for key in required):
        return False
    return all(Decimal("0") <= value <= Decimal("2000") for value in values.values() if value is not None)


def variant_description(display_name: str, generic_name: str | None, quantity: str | None) -> str | None:
    parts: list[str] = []
    for raw_value in (generic_name, quantity):
        value = (raw_value or "").strip()
        if value and normalize_text(value) != normalize_text(display_name) and normalize_text(value) not in {normalize_text(part) for part in parts}:
            parts.append(value)
    return truncate(" · ".join(parts), 512) if parts else None


def off_quality_score(*, display_name: str, brand: str | None, variant: str | None, serving: str | None, completeness: str | None) -> int:
    score = 35
    score += 20 if brand else 0
    score += 15 if variant else 0
    score += 5 if serving else 0
    score += 10 if len(normalize_text(display_name).split()) > 1 else 0
    completeness_value = as_decimal(completeness)
    if completeness_value is not None:
        score += min(15, max(0, int(completeness_value * 15)))
    return min(score, 100)


def has_useful_product_identity(display_name: str, brand: str | None, variant: str | None) -> bool:
    return bool(brand or variant or len(normalize_text(display_name).split()) > 1)


def parse_mass_portion(serving: str | None) -> dict[str, object] | None:
    """Return a product-specific household measure only when mass is explicit.

    OFF's numeric serving_quantity does not identify whether it represents grams
    or millilitres, so the human-readable serving text is deliberately the source
    of truth here. This prevents a bottle measured in ml from becoming an invented
    gram conversion.
    """
    if not serving:
        return None
    normalized = unicodedata.normalize("NFKD", serving).encode("ascii", "ignore").decode("ascii").casefold()
    mass_matches = list(re.finditer(r"(?<![a-z])([0-9]+(?:[.,][0-9]+)?)\s*(kg|g)\b", normalized))
    if not mass_matches:
        return None
    mass_match = mass_matches[-1]
    total_grams = as_decimal(mass_match.group(1))
    if total_grams is None:
        return None
    if mass_match.group(2) == "kg":
        total_grams *= Decimal("1000")
    for pattern, unit, label in PORTION_UNITS:
        unit_match = re.search(rf"(?:(\d+(?:[.,]\d+)?)\s*(?:x\s*)?)?\b(?:{pattern})\b", normalized)
        if unit_match is None:
            continue
        count = as_decimal(unit_match.group(1)) or Decimal("1")
        if count <= 0:
            return None
        grams_per_unit = (total_grams / count).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)
        if grams_per_unit <= 0 or grams_per_unit > Decimal("10000"):
            return None
        return {"label": label, "unit": unit, "amount_g": grams_per_unit, "default_quantity": count}
    if total_grams <= 0 or total_grams > Decimal("10000"):
        return None
    return {
        "label": "ración",
        "unit": "serving",
        "amount_g": total_grams.quantize(Decimal("0.001"), rounding=ROUND_HALF_UP),
        "default_quantity": Decimal("1"),
    }


def parse_package_portion(
    quantity: str | None,
    *,
    display_name: str,
    categories_tags: str | None,
) -> dict[str, object] | None:
    """Parse package mass without treating every full package as a serving.

    Explicit multipacks provide a reliable individual unit. A lone package mass
    is selected by default only for bounded, recognizably single-serve desserts.
    Other products still expose the exact full-package option without preselecting it.
    """
    if not quantity:
        return None
    normalized = unicodedata.normalize("NFKD", quantity.replace("×", "x")).encode("ascii", "ignore").decode("ascii").casefold()
    multipack = re.search(r"\b([0-9]+)\s*x\s*([0-9]+(?:[.,][0-9]+)?)\s*(kg|g)\b", normalized)
    if multipack:
        count = as_decimal(multipack.group(1))
        amount = as_decimal(multipack.group(2))
        if count is None or count <= 1 or amount is None:
            return None
        if multipack.group(3) == "kg":
            amount *= Decimal("1000")
        if amount <= 0 or amount > Decimal("10000"):
            return None
        return {
            "label": "unidad",
            "unit": "unit",
            "amount_g": amount.quantize(Decimal("0.001"), rounding=ROUND_HALF_UP),
            "default_quantity": Decimal("1"),
        }
    single = re.fullmatch(r"\s*([0-9]+(?:[.,][0-9]+)?)\s*(kg|g)\s*", normalized)
    if single is None:
        return None
    amount = as_decimal(single.group(1))
    if amount is None:
        return None
    if single.group(2) == "kg":
        amount *= Decimal("1000")
    if amount <= 0 or amount > Decimal("10000"):
        return None
    category_tags = {tag.strip().casefold() for tag in (categories_tags or "").split(",")}
    individual = amount <= Decimal("300") and (
        bool(category_tags & INDIVIDUAL_PACKAGE_CATEGORY_TAGS)
        or bool(INDIVIDUAL_PACKAGE_NAME.search(normalize_text(display_name)))
    )
    return {
        "label": "envase",
        "unit": "package",
        "amount_g": amount.quantize(Decimal("0.001"), rounding=ROUND_HALF_UP),
        "default_quantity": Decimal("1") if individual else None,
    }


def product_portions(
    *,
    serving: str | None,
    quantity: str | None,
    display_name: str,
    categories_tags: str | None,
) -> list[dict[str, object]]:
    serving_portion = parse_mass_portion(serving)
    package_portion = parse_package_portion(
        quantity,
        display_name=display_name,
        categories_tags=categories_tags,
    )
    portions: list[dict[str, object]] = []
    for portion in (serving_portion, package_portion):
        if portion is None or any(current["label"] == portion["label"] for current in portions):
            continue
        if portions and portion["default_quantity"] is not None:
            portion = {**portion, "default_quantity": None}
        portions.append(portion)
    return portions


class FoodEtl:
    def __init__(self, *, database_url: str, paths: SourcePaths, countries: frozenset[str] = frozenset({"en:spain", "en:european-union"}), batch_size: int = 1_000) -> None:
        self.paths = paths
        self.countries = countries
        self.batch_size = batch_size
        # El mismo esquema que usa el servicio (src/database/core.py).
        connect_args = {"options": "-c search_path=nutricion,public"} if database_url.startswith("postgresql") else {}
        self.session_factory = sessionmaker(create_engine(database_url, connect_args=connect_args), autoflush=False)

    def run(self, source: str) -> ImportResult:
        self.validate_sources()
        name = OFF_SOURCE if source == "off" else USDA_SOURCE
        files = [self.paths.open_food_facts] if source == "off" else list(self.paths.usda)
        result = ImportResult()
        with self.session_factory() as session:
            batch = FoodImportBatch(source=name, source_version=" ".join(f.name for f in files)[-128:], status="running", started_at=datetime.now(UTC),
                                    records_read=0, records_imported=0, records_rejected=0)
            session.add(batch)
            session.commit()
            try:
                self._import_records(session, name, self.open_food_facts_records() if source == "off" else self.usda_records(), result)
                batch.status = "completed"
                batch.completed_at = datetime.now(UTC)
                batch.records_read = result.inserted + result.updated + result.skipped + result.invalid
                batch.records_imported = result.inserted + result.updated
                batch.records_rejected = result.invalid
                session.commit()
            except Exception:
                session.rollback()
                session.execute(update(FoodImportBatch).where(FoodImportBatch.id == batch.id).values(status="failed", completed_at=datetime.now(UTC)))
                session.commit()
                raise
        return result

    def validate_sources(self) -> None:
        off = self.paths.open_food_facts
        if off is not None:
            try:
                with gzip.open(off, "rb") as stream:
                    if not stream.read(1):
                        raise SourceValidationError(f"{off.name} está vacío")
                    while stream.read(1024 * 1024):
                        pass
            except (OSError, EOFError) as exc:
                raise SourceValidationError(f"{off.name} está incompleto o dañado") from exc
        for path in self.paths.usda:
            if not zipfile.is_zipfile(path):
                raise SourceValidationError(f"{path.name} no es un ZIP válido")

    def open_food_facts_records(self) -> Iterator[dict[str, object]]:
        with gzip.open(self.paths.open_food_facts, "rt", encoding="utf-8", errors="replace", newline="") as stream:
            for row in csv.DictReader(stream, delimiter="\t"):
                if self.countries.isdisjoint((row.get("countries_tags") or "").split(",")):
                    yield {"skipped": True}
                    continue
                display_name = (row.get("product_name") or row.get("generic_name") or "").strip()
                source_id = (row.get("code") or "").strip()
                nutrients = {
                    "calories": as_decimal(row.get("energy-kcal_100g")),
                    "protein": as_decimal(row.get("proteins_100g")),
                    "carbohydrates": as_decimal(row.get("carbohydrates_100g")),
                    "fat": as_decimal(row.get("fat_100g")),
                    "fiber": as_decimal(row.get("fiber_100g")),
                    "sugars": as_decimal(row.get("sugars_100g")),
                }
                if not source_id or not display_name or not valid_nutrients(nutrients):
                    yield {"invalid": True}
                    continue
                brand = (row.get("brands") or "").split(",")[0].strip() or None
                variant = variant_description(display_name, row.get("generic_name"), row.get("quantity"))
                quality_score = off_quality_score(
                    display_name=display_name,
                    brand=brand,
                    variant=variant,
                    serving=row.get("serving_size"),
                    completeness=row.get("completeness"),
                )
                if not has_useful_product_identity(display_name, brand, variant):
                    quality_score = min(quality_score, 25)
                yield self._record(
                    source=OFF_SOURCE,
                    source_id=source_id,
                    display_name=display_name,
                    brand=brand,
                    barcode=row.get("code"),
                    image_url=off_image_url(row.get("image_small_url")) or off_image_url(row.get("image_url")),
                    nutrients=nutrients,
                    serving=row.get("serving_size"),
                    portions=product_portions(
                        serving=row.get("serving_size"),
                        quantity=row.get("quantity"),
                        display_name=display_name,
                        categories_tags=row.get("categories_tags"),
                    ),
                    updated_at=row.get("last_modified_datetime"),
                    catalogue_type="product",
                    variant=variant,
                    quality_score=quality_score,
                )

    def usda_records(self) -> Iterator[dict[str, object]]:
        for path in self.paths.usda:
            yield from self._usda_file_records(path)

    def _usda_file_records(self, path: Path) -> Iterator[dict[str, object]]:
        with zipfile.ZipFile(path) as archive:
            names = {Path(item.filename).name: item.filename for item in archive.infolist()}
            required = {"food.csv", "food_nutrient.csv"}
            missing = required - names.keys()
            if missing:
                raise SourceValidationError(f"A {path.name} le faltan ficheros: {', '.join(sorted(missing))}")
            # The nutrients go to a temporary on-disk index, to keep memory use low on small servers.
            with tempfile.TemporaryDirectory(prefix="food-etl-usda-") as temp_dir:
                connection = sqlite3.connect(Path(temp_dir) / "nutrients.sqlite3")
                connection.execute("CREATE TABLE nutrients (fdc_id TEXT, nutrient TEXT, amount TEXT, PRIMARY KEY (fdc_id, nutrient))")
                with archive.open(names["food_nutrient.csv"], "r") as raw:
                    reader = csv.DictReader((line.decode("utf-8", "replace") for line in raw))
                    pending: list[tuple[str, str, str]] = []
                    for row in reader:
                        nutrient = USDA_NUTRIENTS.get(row.get("nutrient_id", ""))
                        amount = as_decimal(row.get("amount"))
                        if nutrient and amount is not None:
                            pending.append((row["fdc_id"], nutrient, str(amount)))
                        if len(pending) == self.batch_size:
                            connection.executemany("INSERT OR REPLACE INTO nutrients VALUES (?, ?, ?)", pending)
                            connection.commit()
                            pending.clear()
                    if pending:
                        connection.executemany("INSERT OR REPLACE INTO nutrients VALUES (?, ?, ?)", pending)
                        connection.commit()
                with archive.open(names["food.csv"], "r") as raw:
                    for row in csv.DictReader((line.decode("utf-8", "replace") for line in raw)):
                        if row.get("data_type") not in USDA_ALLOWED_TYPES:
                            yield {"skipped": True}
                            continue
                        nutrient_rows = connection.execute("SELECT nutrient, amount FROM nutrients WHERE fdc_id = ?", (row.get("fdc_id"),)).fetchall()
                        nutrients = {name: as_decimal(amount) for name, amount in nutrient_rows}
                        if not row.get("description") or not valid_nutrients(nutrients):
                            yield {"invalid": True}
                            continue
                        yield self._record(
                            source=USDA_SOURCE,
                            source_id=row["fdc_id"],
                            display_name=row["description"].strip(),
                            brand=None,
                            barcode=None,
                            image_url=None,
                            nutrients=nutrients,
                            serving=None,
                            portions=[],
                            updated_at=row.get("publication_date"),
                            catalogue_type="generic",
                            variant=None,
                            quality_score=90 if row.get("data_type") == "foundation_food" else 80,
                        )
                connection.close()

    def _record(
        self,
        source: str,
        source_id: str,
        display_name: str,
        brand: str | None,
        barcode: str | None,
        image_url: str | None,
        nutrients: dict[str, Decimal | None],
        serving: str | None,
        portions: list[dict[str, object]],
        updated_at: str | None,
        *,
        catalogue_type: str,
        variant: str | None,
        quality_score: int,
    ) -> dict[str, object]:
        display_name = truncate(display_name, 512) or ""
        brand = truncate(brand, 256)
        return {
            "source": source, "source_id": truncate(source_id, 128) or "",
            "barcode": truncate(barcode, 32), "image_url": image_url,
            "display_name": display_name, "normalized_name": normalize_text(display_name),
            "brand": brand, "normalized_brand": normalize_text(brand) if brand else None,
            "catalogue_type": catalogue_type,
            "variant_description": truncate(variant, 512),
            "normalized_variant": normalize_text(variant) if variant else None,
            "quality_score": quality_score,
            "serving_description": truncate(serving, 256), "serving_quantity": None, "serving_unit": None,
            "calories_per_100g": nutrients["calories"], "protein_per_100g": nutrients["protein"],
            "carbohydrates_per_100g": nutrients["carbohydrates"], "fat_per_100g": nutrients["fat"],
            "fiber_per_100g": nutrients.get("fiber"), "sugars_per_100g": nutrients.get("sugars"),
            "source_metadata": {"source_updated_at": updated_at} if updated_at else None, "is_active": True,
            "portions": portions,
        }

    def _import_records(self, session: Session, source: str, records: Iterable[dict[str, object]], result: ImportResult) -> None:
        pending: list[dict[str, object]] = []
        for record in records:
            if record.get("invalid"):
                result.invalid += 1
                continue
            if record.get("skipped"):
                result.skipped += 1
                continue
            pending.append(record)
            if len(pending) == self.batch_size:
                self._upsert_batch(session, source, pending, result)
                pending.clear()
        if pending:
            self._upsert_batch(session, source, pending, result)

    def _upsert_batch(self, session: Session, source: str, records: list[dict[str, object]], result: ImportResult) -> None:
        source_ids = [str(record["source_id"]) for record in records]
        existing = set(session.scalars(select(FoodCatalogItem.source_id).where(FoodCatalogItem.source == source, FoodCatalogItem.source_id.in_(source_ids))))
        catalogue_records = [{key: value for key, value in record.items() if key != "portions"} for record in records]
        statement = insert(FoodCatalogItem).values(catalogue_records)
        updates = {column.name: getattr(statement.excluded, column.name) for column in FoodCatalogItem.__table__.columns if column.name not in {"id", "created_at", "source", "source_id"}}
        session.execute(statement.on_conflict_do_update(constraint="uq_food_catalog_source_identity", set_=updates))
        imported_foods = {
            food.source_id: food
            for food in session.scalars(
                select(FoodCatalogItem).where(
                    FoodCatalogItem.source == source,
                    FoodCatalogItem.source_id.in_(source_ids),
                )
            ).all()
        }
        imported_ids = [food.id for food in imported_foods.values()]
        if imported_ids:
            session.execute(delete(FoodPortion).where(FoodPortion.food_catalog_item_id.in_(imported_ids)))
        for record in records:
            food = imported_foods[str(record["source_id"])]
            for portion in record["portions"]:
                session.add(FoodPortion(food_catalog_item_id=food.id, **portion))
        session.commit()
        result.updated += len(existing)
        result.inserted += len(records) - len(existing)
