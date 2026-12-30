from datetime import UTC, date, datetime
from uuid import UUID
from decimal import Decimal

from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session

from src.database.core import Base
from src.entities.models import FoodCatalogItem, FoodEntry, FoodPortion, User, UserFoodUsage
from src.meals.models import CreateMealRequest, MealItemRequest, UpdateMealRequest
from src.meals.service import create_meal, daily_meals, delete_meal, get_meal, update_meal


def make_food() -> FoodCatalogItem:
    return FoodCatalogItem(
        source="test", source_id="chicken", display_name="Pechuga de pollo", normalized_name="pechuga de pollo",
        brand="Granja local", barcode="8412345678905", catalogue_type="product",
        variant_description="Filetes", serving_description="1 filete (120 g)",
        calories_per_100g=Decimal("165"), protein_per_100g=Decimal("31"), carbohydrates_per_100g=Decimal("0"),
        fat_per_100g=Decimal("4"), fiber_per_100g=Decimal("1.5"), sugars_per_100g=Decimal("0.5"), is_active=True,
    )


def test_saved_meal_snapshots_can_be_edited_and_deleted() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        food = make_food()
        food.image_url = "https://images.openfoodfacts.org/images/products/chicken.jpg"
        db.add_all([user, food])
        db.commit()
        request = CreateMealRequest(
            user_id=user.id, meal_type="lunch", logged_at=datetime(2026, 9, 1, 14, tzinfo=UTC),
            items=[MealItemRequest(food_catalog_item_id=food.id, grams=Decimal("100"), quantity=Decimal("100"), unit="g")],
        )
        created = create_meal(db, request)
        assert created.meal_type == "lunch"
        assert created.logged_at.replace(tzinfo=UTC) == request.logged_at
        assert len(created.items) == 1
        detail = get_meal(db, created.id, user.id)
        assert detail.calories == Decimal("165")
        assert detail.items[0].food_name == "Pechuga de pollo"
        assert detail.items[0].image_url == food.image_url
        assert detail.items[0].brand == "Granja local"
        assert detail.items[0].catalogue_type == "product"
        assert detail.items[0].fiber == Decimal("1.5")
        assert detail.items[0].sugars == Decimal("0.5")
        original_entry_id = detail.items[0].id
        food.calories_per_100g = Decimal("999")
        food.protein_per_100g = Decimal("99")
        db.commit()
        updated = update_meal(db, created.id, user.id, UpdateMealRequest(
            meal_type="dinner", logged_at=request.logged_at,
            items=[MealItemRequest(entry_id=original_entry_id, food_catalog_item_id=food.id, grams=Decimal("200"), quantity=Decimal("200"), unit="g")],
        ))
        assert updated.meal_type == "dinner"
        assert updated.calories == Decimal("330")
        assert updated.protein == Decimal("62")
        assert updated.items[0].fiber == Decimal("3.0")
        assert updated.items[0].sugars == Decimal("1.0")
        assert updated.items[0].id == original_entry_id
        usage = db.get(UserFoodUsage, {"user_id": user.id, "food_catalog_item_id": food.id})
        assert usage and usage.use_count == 1
        delete_meal(db, created.id, user.id)
        try:
            get_meal(db, created.id, user.id)
        except LookupError:
            pass
        else:
            raise AssertionError("Deleted meal should not be available")


def test_daily_meals_respects_the_browser_local_day_near_midnight() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        food = make_food()
        db.add_all([user, food])
        db.commit()
        create_meal(db, CreateMealRequest(
            user_id=user.id,
            meal_type="dinner",
            logged_at=datetime(2026, 9, 10, 22, 30, tzinfo=UTC),
            items=[MealItemRequest(food_catalog_item_id=food.id, grams=100, quantity=100, unit="g")],
        ))

        assert len(daily_meals(db, user.id, datetime(2026, 9, 11, tzinfo=UTC).date(), -120).meals) == 1
        assert daily_meals(db, user.id, datetime(2026, 9, 10, tzinfo=UTC).date(), -120).meals == []


def test_update_preserves_or_removes_snapshot_entries_and_snapshots_new_food() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        first = make_food()
        second = make_food()
        second.source_id = "rice"
        second.display_name = "Arroz"
        second.normalized_name = "arroz"
        second.calories_per_100g = Decimal("130")
        db.add_all([user, first, second])
        db.commit()
        logged_at = datetime(2026, 9, 1, 14, tzinfo=UTC)
        created = create_meal(db, CreateMealRequest(
            user_id=user.id, meal_type="lunch", logged_at=logged_at,
            items=[MealItemRequest(food_catalog_item_id=first.id, grams=Decimal("100"), quantity=Decimal("100"), unit="g")],
        ))

        updated = update_meal(db, created.id, user.id, UpdateMealRequest(
            meal_type="lunch", logged_at=logged_at,
            items=[MealItemRequest(food_catalog_item_id=second.id, grams=Decimal("50"), quantity=Decimal("50"), unit="g")],
        ))

        assert len(updated.items) == 1
        assert updated.items[0].food_name == "Arroz"
        assert updated.items[0].calories == Decimal("65")
        assert db.get(FoodEntry, created.items[0].id) is None


def test_product_portion_controls_quantity_and_gram_equivalent() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        food = make_food()
        db.add_all([user, food])
        db.flush()
        portion = FoodPortion(food_catalog_item_id=food.id, label="loncha", unit="slice", amount_g=Decimal("32"))
        db.add(portion)
        db.commit()

        created = create_meal(db, CreateMealRequest(
            user_id=user.id,
            meal_type="lunch",
            logged_at=datetime(2026, 9, 1, 14, tzinfo=UTC),
            items=[MealItemRequest(
                food_catalog_item_id=food.id,
                portion_id=portion.id,
                quantity=Decimal("2"),
                unit="slice",
                grams=Decimal("64"),
            )],
        ))

        assert created.items[0].quantity == Decimal("2")
        assert created.items[0].unit == "slice"
        assert created.items[0].grams == Decimal("64")
        assert created.items[0].portions[0].label == "loncha"
        assert created.calories == Decimal("105.6")


def test_product_portion_rejects_a_client_invented_gram_equivalent() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        food = make_food()
        db.add_all([user, food])
        db.flush()
        portion = FoodPortion(food_catalog_item_id=food.id, label="loncha", unit="slice", amount_g=Decimal("20"))
        db.add(portion)
        db.commit()

        try:
            create_meal(db, CreateMealRequest(
                user_id=user.id,
                meal_type="lunch",
                logged_at=datetime(2026, 9, 1, 14, tzinfo=UTC),
                items=[MealItemRequest(
                    food_catalog_item_id=food.id,
                    portion_id=portion.id,
                    quantity=Decimal("1"),
                    unit="slice",
                    grams=Decimal("99"),
                )],
            ))
        except ValueError as exc:
            assert "does not match" in str(exc)
        else:
            raise AssertionError("An invented gram equivalent must be rejected")


def test_historical_portion_keeps_its_saved_conversion_after_catalogue_refresh() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        food = make_food()
        db.add_all([user, food])
        db.flush()
        portion = FoodPortion(food_catalog_item_id=food.id, label="loncha", unit="slice", amount_g=Decimal("32"))
        db.add(portion)
        db.commit()
        logged_at = datetime(2026, 9, 1, 14, tzinfo=UTC)
        created = create_meal(db, CreateMealRequest(
            user_id=user.id,
            meal_type="lunch",
            logged_at=logged_at,
            items=[MealItemRequest(food_catalog_item_id=food.id, portion_id=portion.id, quantity=2, unit="slice", grams=64)],
        ))
        portion.amount_g = Decimal("40")
        db.commit()

        updated = update_meal(db, created.id, user.id, UpdateMealRequest(
            meal_type="lunch",
            logged_at=logged_at,
            items=[MealItemRequest(entry_id=created.items[0].id, food_catalog_item_id=food.id, quantity=3, unit="slice", grams=96)],
        ))

        assert updated.items[0].grams == Decimal("96")
        assert updated.calories == Decimal("158.4")


def test_daily_meals_uses_a_fixed_number_of_queries() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    day = datetime(2026, 9, 1, 14, tzinfo=UTC)
    image_url = "https://images.openfoodfacts.org/images/products/chicken.jpg"
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        food = make_food()
        food.image_url = image_url
        db.add_all([user, food])
        db.commit()
        for meal_type in ("lunch", "dinner"):
            create_meal(db, CreateMealRequest(
                user_id=user.id,
                meal_type=meal_type,
                logged_at=day,
                items=[MealItemRequest(food_catalog_item_id=food.id, grams=Decimal("100"), quantity=Decimal("100"), unit="g")],
            ))
        rice = make_food()
        rice.source_id, rice.barcode, rice.display_name = "rice", None, "Arroz blanco"
        db.add(rice)
        db.commit()
        create_meal(db, CreateMealRequest(
            user_id=user.id,
            meal_type="snack",
            logged_at=day,
            items=[
                MealItemRequest(food_catalog_item_id=rice.id, grams=Decimal("50"), quantity=Decimal("50"), unit="g"),
                MealItemRequest(food_catalog_item_id=food.id, grams=Decimal("50"), quantity=Decimal("50"), unit="g"),
            ],
        ))
        user_id = user.id

        statements = 0

        def count_statement(*_args: object) -> None:
            nonlocal statements
            statements += 1

        event.listen(engine, "before_cursor_execute", count_statement)
        response = daily_meals(db, user_id, day.date())
        event.remove(engine, "before_cursor_execute", count_statement)

    # Totales por comida en una consulta y los nombres de todas en otra: sin N+1.
    assert statements == 2
    assert len(response.meals) == 3
    # Las tres tienen la misma hora: su orden entre ellas no está fijado, así que se buscan por tipo.
    by_type = {meal.meal_type: meal for meal in response.meals}
    assert by_type["lunch"].preview_image_url == image_url
    assert by_type["lunch"].item_count == 1
    assert by_type["lunch"].food_names == ["Pechuga de pollo"]
    # El orden dentro de una comida es el de creación, que no se distingue en una misma transacción (igual que en el detalle).
    assert sorted(by_type["snack"].food_names) == ["Arroz blanco", "Pechuga de pollo"]


def test_creating_a_meal_twice_with_the_same_client_id_does_not_duplicate_it() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    client_id = UUID("6f1c2a4e-1111-4c3b-9a55-2b8f0e7d9c01")
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        other = User(display_name="Otra", email="otra@example.com")
        food = make_food()
        db.add_all([user, other, food])
        db.commit()
        request = CreateMealRequest(
            id=client_id, user_id=user.id, meal_type="lunch", logged_at=datetime(2026, 9, 1, 14, tzinfo=UTC),
            items=[MealItemRequest(food_catalog_item_id=food.id, grams=Decimal("100"), quantity=Decimal("100"), unit="g")],
        )
        first = create_meal(db, request)
        again = create_meal(db, request)
        meals = daily_meals(db, user.id, date(2026, 9, 1))
        try:
            create_meal(db, request.model_copy(update={"user_id": other.id}))
            stolen = False
        except FileExistsError:
            stolen = True

    assert first.id == again.id == client_id
    assert len(meals.meals) == 1 and len(again.items) == 1
    assert stolen
