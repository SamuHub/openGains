import csv
import gzip
import zipfile
from decimal import Decimal

import pytest

from importar.catalogo import FoodEtl, SourcePaths, SourceValidationError, has_useful_product_identity, off_image_url, off_quality_score, parse_mass_portion, parse_package_portion, product_portions, variant_description


def test_variant_description_keeps_only_distinguishing_identity() -> None:
    assert variant_description("Pollo", "Pollo", "500 g") == "500 g"
    assert variant_description("Pechuga de pollo", "Pollo cocinado sin piel", "500 g") == "Pollo cocinado sin piel · 500 g"


def test_single_token_product_requires_brand_or_variant() -> None:
    assert not has_useful_product_identity("Pollo", None, None)
    assert has_useful_product_identity("Pollo", "Marca", None)
    assert has_useful_product_identity("Pollo", None, "500 g")


def test_quality_score_rewards_identifying_metadata() -> None:
    sparse = off_quality_score(display_name="Pollo", brand=None, variant=None, serving=None, completeness="0.4")
    identified = off_quality_score(display_name="Pollo asado", brand="Marca", variant="500 g", serving="100 g", completeness="0.9")
    assert identified > sparse


def test_off_thumbnail_accepts_only_off_https_urls() -> None:
    valid = "https://images.openfoodfacts.org/images/products/123/front_es.3.200.jpg"
    assert off_image_url(valid) == valid
    assert off_image_url("http://images.openfoodfacts.org/images/products/123.jpg") is None
    assert off_image_url("https://example.com/product.jpg") is None


def test_mass_portion_uses_only_explicit_product_specific_grams() -> None:
    assert parse_mass_portion("2 slices (64 g)") == {
        "label": "loncha", "unit": "slice", "amount_g": Decimal("32"), "default_quantity": Decimal("2"),
    }
    assert parse_mass_portion("1 cucharada (15 g)") == {
        "label": "cucharada", "unit": "spoon", "amount_g": Decimal("15"), "default_quantity": Decimal("1"),
    }
    assert parse_mass_portion("100 ml (103 g)") == {
        "label": "ml", "unit": "ml", "amount_g": Decimal("1.03"), "default_quantity": Decimal("100"),
    }
    assert parse_mass_portion("125 g") == {
        "label": "ración", "unit": "serving", "amount_g": Decimal("125"), "default_quantity": Decimal("1"),
    }
    assert parse_mass_portion("1 bottle (591 ml)") is None
    assert parse_mass_portion("1 slice") is None


def test_package_portion_defaults_one_item_from_an_explicit_multipack() -> None:
    assert parse_package_portion("6 × 100 g", display_name="Yogur líquido", categories_tags="en:yogurts") == {
        "label": "unidad", "unit": "unit", "amount_g": Decimal("100"), "default_quantity": Decimal("1"),
    }


def test_single_package_defaults_only_for_bounded_single_serve_products() -> None:
    assert parse_package_portion("125g", display_name="Yogur natural", categories_tags="en:yogurts") == {
        "label": "envase", "unit": "package", "amount_g": Decimal("125"), "default_quantity": Decimal("1"),
    }
    assert parse_package_portion("1kg", display_name="Arroz", categories_tags="en:rices") == {
        "label": "envase", "unit": "package", "amount_g": Decimal("1000"), "default_quantity": None,
    }
    assert parse_package_portion("500g", display_name="Yogur natural", categories_tags="en:yogurts") == {
        "label": "envase", "unit": "package", "amount_g": Decimal("500"), "default_quantity": None,
    }


def test_declared_serving_wins_when_package_also_has_a_default() -> None:
    portions = product_portions(
        serving="1 container (125 g)",
        quantity="4 x 125 g",
        display_name="Yogur natural",
        categories_tags="en:yogurts",
    )
    assert len([portion for portion in portions if portion["default_quantity"] is not None]) == 1
    assert portions[0]["unit"] == "package"


COLUMNAS = ["code", "product_name", "generic_name", "brands", "quantity", "countries_tags", "energy-kcal_100g", "proteins_100g", "carbohydrates_100g", "fat_100g"]


def test_open_food_facts_keeps_only_the_chosen_countries(tmp_path) -> None:
    ruta = tmp_path / "off.csv.gz"
    with gzip.open(ruta, "wt", encoding="utf-8", newline="") as f:
        w = csv.writer(f, delimiter="\t")
        w.writerow(COLUMNAS)
        w.writerow(["1", "Galletas", "", "Marca", "200 g", "en:france,en:spain", "450", "7", "65", "18"])
        w.writerow(["2", "Biscuits", "", "Marque", "200 g", "en:france", "450", "7", "65", "18"])
        w.writerow(["3", "Sin datos", "", "Marca", "", "en:spain", "", "7", "65", "18"])
    def nombres(**extra):
        etl = FoodEtl(database_url="sqlite://", paths=SourcePaths(open_food_facts=ruta), **extra)
        etl.validate_sources()
        return [r.get("display_name") or next(iter(r)) for r in etl.open_food_facts_records()]
    assert nombres() == ["Galletas", "skipped", "invalid"]
    assert nombres(countries=frozenset({"en:france"})) == ["Galletas", "Biscuits", "skipped"]


def test_usda_reads_every_file_and_rejects_a_broken_one(tmp_path) -> None:
    rutas = []
    for i, tipo in enumerate(("sr_legacy_food", "foundation_food")):
        rutas.append(tmp_path / f"{tipo}.zip")
        with zipfile.ZipFile(rutas[-1], "w") as z:
            z.writestr("datos/food.csv", f"fdc_id,data_type,description,publication_date\n{i},{tipo},Food {i},2026-04-30\n9{i},branded_food,Other,2026-04-30\n")
            z.writestr("datos/food_nutrient.csv", "fdc_id,nutrient_id,amount\n" + "".join(f"{i},{n},10\n" for n in (1008, 1003, 1005, 1004)))
    etl = FoodEtl(database_url="sqlite://", paths=SourcePaths(usda=tuple(rutas)))
    etl.validate_sources()
    assert [(r["display_name"], r["quality_score"]) for r in etl.usda_records() if "display_name" in r] == [("Food 0", 80), ("Food 1", 90)]
    rutas[1].write_bytes(rutas[1].read_bytes()[:40])
    with pytest.raises(SourceValidationError):
        etl.validate_sources()
