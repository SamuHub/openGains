from decimal import Decimal

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from src.database.core import Base
from src.entities.models import FoodCatalogItem, FoodFavorite, FoodPortion, User
from src.foods.controller import search as search_endpoint
from src.foods.models import CustomFoodRequest, FoodAliasRequest
from src.foods.barcodes import is_supported_barcode
from src.foods.service import create_custom_food, create_food_alias, resolve_barcode, resolve_food, search_food_groups, search_foods, update_custom_food


def make_food(
    *,
    name: str,
    source_id: str | None = None,
    barcode: str | None = None,
    brand: str | None = None,
    variant: str | None = None,
    calories: str = "100",
) -> FoodCatalogItem:
    return FoodCatalogItem(
        source="test", source_id=source_id or name, display_name=name, normalized_name=name.casefold(),
        barcode=barcode, brand=brand, normalized_brand=brand.casefold() if brand else None,
        variant_description=variant, normalized_variant=variant.casefold() if variant else None,
        calories_per_100g=Decimal(calories), protein_per_100g=Decimal("10"),
        carbohydrates_per_100g=Decimal("10"), fat_per_100g=Decimal("2"), is_active=True,
    )


def test_resolver_returns_single_exact_match() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add(make_food(name="Arroz cocido", barcode="12345678"))
        db.commit()
        result = resolve_food(db, "arroz cocido")

    assert result.status == "resolved"
    assert result.food and result.food.display_name == "Arroz cocido"


def test_resolver_returns_only_portions_mapped_to_the_exact_product() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        first = make_food(name="Queso", source_id="brand-a", brand="Marca A")
        second = make_food(name="Queso", source_id="brand-b", brand="Marca B")
        db.add_all([first, second])
        db.flush()
        db.add_all([
            FoodPortion(food_catalog_item_id=first.id, label="loncha", unit="slice", amount_g=Decimal("20"), default_quantity=Decimal("1")),
            FoodPortion(food_catalog_item_id=second.id, label="loncha", unit="slice", amount_g=Decimal("28")),
        ])
        db.commit()
        result = resolve_food(db, "queso marca a", exact_name="queso", brand="Marca A")

    assert result.food and result.food.portions[0].grams_per_unit == Decimal("20")
    assert result.food.portions[0].default_quantity == Decimal("1")


def test_resolver_collapses_nutritionally_equivalent_source_duplicates() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([make_food(name="Yogur proteico", source_id="one"), make_food(name="Yogur proteico", source_id="two", barcode="12345678")])
        db.commit()
        result = resolve_food(db, "yogur proteico")

    assert result.status == "resolved"


def test_resolver_never_silently_chooses_meaningfully_different_duplicates() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([
            make_food(name="Pollo", source_id="lean", calories="110"),
            make_food(name="Pollo", source_id="prepared", calories="220"),
        ])
        db.commit()
        result = resolve_food(db, "pollo")

    assert result.status == "ambiguous"
    assert len(result.candidates) == 2


def test_search_normalizes_accents() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add(make_food(name="Platano", barcode="12345678"))
        db.commit()
        results = search_foods(db, "plátano")

    assert [result.display_name for result in results] == ["Platano"]


def test_search_prioritizes_exact_and_name_matches() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([
            make_food(name="Harina de arroz", source_id="contains"),
            make_food(name="Arroz", source_id="exact"),
            make_food(name="Arroz cocido", source_id="prefix"),
            make_food(name="Barritas muesli", brand="Hacendado", variant="Con yogur"),
            make_food(name="Batido con yogur", brand="Hacendado", source_id="shake"),
            make_food(name="Yogur natural", brand="Hacendado", source_id="yogurt"),
        ])
        db.commit()
        results = search_foods(db, "arroz")
        yogurt_results = search_foods(db, "yogur hacendado")

    assert [result.display_name for result in results] == ["Arroz", "Arroz cocido", "Harina de arroz"]
    assert [result.display_name for result in yogurt_results] == ["Yogur natural", "Batido con yogur", "Barritas muesli"]


def test_search_matches_query_tokens_in_any_order_and_across_variant() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add(make_food(name="Pechuga de pollo", variant="Cocinada sin piel"))
        db.commit()
        results = search_foods(db, "pollo piel cocinada")

    assert [result.display_name for result in results] == ["Pechuga de pollo"]


def test_search_treats_spanish_connectors_as_optional() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add(make_food(name="Yogur natural", brand="Hacendado"))
        db.commit()
        with_connector = search_foods(db, "yogur de hacendado")
        without_connector = search_foods(db, "yogur hacendado")

    assert [food.id for food in with_connector] == [food.id for food in without_connector]


def test_resolver_uses_structured_brand_for_an_exact_identity() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([
            make_food(name="Yogur natural", brand="Hacendado", source_id="hacendado"),
            make_food(name="Yogur natural", brand="Otra marca", source_id="other"),
        ])
        db.commit()
        result = resolve_food(
            db,
            "yogur natural hacendado",
            exact_name="yogur natural",
            brand="Hacendado",
        )

    assert result.status == "resolved"
    assert result.food and result.food.brand == "Hacendado"


def test_search_does_not_match_longer_foreign_word_with_same_prefix() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([
            make_food(name="Pollo asado", source_id="chicken"),
            make_food(name="Pollock cooked", source_id="fish"),
            make_food(name="Salchicha de pollo", source_id="sausage"),
        ])
        db.commit()
        results = search_foods(db, "pollo")
        prefix_results = search_foods(db, "salchic")

    assert [result.display_name for result in results] == ["Pollo asado", "Salchicha de pollo"]
    assert [result.display_name for result in prefix_results] == ["Salchicha de pollo"]


def test_search_groups_same_name_but_keeps_distinct_nutrition_as_variants() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([
            make_food(name="Pollo", source_id="one", calories="110"),
            make_food(name="Pollo", source_id="two", calories="220"),
            make_food(name="Pollo", source_id="duplicate", calories="111"),
        ])
        db.commit()
        groups = search_food_groups(db, "pollo")

    assert len(groups) == 1
    assert len(groups[0].candidates) == 2


def test_search_uses_user_favorites_between_equally_relevant_matches() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        first = make_food(name="Arroz basmati", source_id="basmati")
        favorite = make_food(name="Arroz integral", source_id="integral")
        db.add_all([user, first, favorite])
        db.flush()
        db.add(FoodFavorite(user_id=user.id, food_catalog_item_id=favorite.id))
        db.commit()
        results = search_foods(db, "arroz", user_id=user.id)

    assert [result.display_name for result in results] == ["Arroz integral", "Arroz basmati"]


def test_search_endpoint_paginates_without_repeating_candidates() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        db.add(user)
        db.add_all([make_food(name=f"Arroz {index}", source_id=str(index)) for index in range(5)])
        db.commit()
        first = search_endpoint(query="arroz", current_user=user, db=db, user_id=user.id, cursor=0, limit=2)
        second = search_endpoint(query="arroz", current_user=user, db=db, user_id=user.id, cursor=int(first.next_cursor or 0), limit=2)

    assert first.next_cursor == "2"
    assert second.next_cursor == "4"
    assert {food.id for food in first.results}.isdisjoint(food.id for food in second.results)


def test_alias_resolves_a_custom_food_before_catalogue() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        db.add(user)
        db.commit()
        custom = create_custom_food(db, CustomFoodRequest(user_id=user.id, display_name="Mi avena", calories_per_100g=370, protein_per_100g=13, carbohydrates_per_100g=60, fat_per_100g=7))
        create_food_alias(db, FoodAliasRequest(user_id=user.id, alias="la avena de siempre", user_food_id=custom.id))
        result = resolve_food(db, "la avena de siempre", user_id=user.id)

    assert result.status == "resolved"
    assert result.food and result.food.id == custom.id


def test_alias_puts_its_food_first_in_search_even_if_the_name_differs() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        db.add(user)
        db.add_all([make_food(name="Pan integral"), make_food(name="Tostada de trigo"), make_food(name="Tostada de maíz")])
        db.commit()
        pan = next(food for food in search_foods(db, "pan integral") if food.display_name == "Pan integral")
        create_food_alias(db, FoodAliasRequest(user_id=user.id, alias="Tostada", food_catalog_item_id=pan.id))
        mine = search_foods(db, "tostada", user_id=user.id)
        anonymous = search_foods(db, "tostada")

    assert mine[0].id == pan.id
    assert {food.display_name for food in mine[1:]} == {"Tostada de trigo", "Tostada de maíz"}
    assert pan.id not in {food.id for food in anonymous}


def test_custom_food_can_be_updated_by_its_owner() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        db.add(user)
        db.commit()
        custom = create_custom_food(db, CustomFoodRequest(user_id=user.id, display_name="Barrita", calories_per_100g=300, protein_per_100g=10, carbohydrates_per_100g=30, fat_per_100g=10))
        updated = update_custom_food(db, custom.id, CustomFoodRequest(user_id=user.id, display_name="Barrita proteína", barcode="8412345678905", calories_per_100g=310, protein_per_100g=20, carbohydrates_per_100g=25, fat_per_100g=9))

    assert updated.display_name == "Barrita proteína"
    assert updated.barcode == "8412345678905"


def test_barcode_validation_preserves_leading_zeroes_and_rejects_invalid_checksums() -> None:
    assert is_supported_barcode("01234565")
    assert is_supported_barcode("036000291452")
    assert is_supported_barcode("8412345678905")
    assert not is_supported_barcode("8412345678906")
    assert not is_supported_barcode("12345")


def test_barcode_resolution_collapses_equivalent_rows_and_exposes_conflicts() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([
            make_food(name="Yogur", source_id="best", barcode="8412345678905", calories="100"),
            make_food(name="Yogur duplicado", source_id="duplicate", barcode="8412345678905", calories="102"),
        ])
        db.commit()
        equivalent = resolve_barcode(db, "8412345678905")
        db.add(make_food(name="Otro producto", source_id="conflict", barcode="8412345678905", calories="250"))
        db.commit()
        conflict = resolve_barcode(db, "8412345678905")

    assert equivalent.status == "resolved"
    assert conflict.status == "ambiguous"
    assert len(conflict.candidates) == 2
