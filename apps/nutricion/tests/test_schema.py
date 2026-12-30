from src.database.core import Base
import src.entities  # noqa: F401


def test_core_schema_contains_all_documented_tables() -> None:
    expected = {
        "users", "user_preferences", "food_catalog_items", "food_portions",
        "user_foods", "meals", "food_entries", "food_aliases", "user_food_usage",
        "food_favorites", "recipes", "recipe_items", "nutrition_goals",
        "weight_entries", "weight_goals", "food_import_batches",
    }

    assert expected == set(Base.metadata.tables)


def test_food_entry_uses_historical_nutrition_snapshot_columns() -> None:
    columns = Base.metadata.tables["food_entries"].columns

    assert {"calories_snapshot", "protein_snapshot", "carbohydrates_snapshot", "fat_snapshot"} <= set(columns.keys())


def test_domain_tables_enforce_source_and_version_integrity() -> None:
    food_entry = Base.metadata.tables["food_entries"]
    food_alias = Base.metadata.tables["food_aliases"]
    weight_goal = Base.metadata.tables["weight_goals"]

    assert "ck_food_entry_at_most_one_source" in {constraint.name for constraint in food_entry.constraints}
    assert "ck_food_alias_exactly_one_source" in {constraint.name for constraint in food_alias.constraints}
    assert "uq_weight_goal_version" in {constraint.name for constraint in weight_goal.constraints}


def test_saved_meals_have_reuse_metadata_and_account_local_names() -> None:
    recipes = Base.metadata.tables["recipes"]
    recipe_items = Base.metadata.tables["recipe_items"]

    assert {"meal_type", "preferred_time", "updated_at", "last_used_at", "use_count"} <= set(recipes.columns.keys())
    assert "position" in recipe_items.columns.keys()
    assert "uq_recipe_user_normalized_name" in {constraint.name for constraint in recipes.constraints}
