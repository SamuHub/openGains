from __future__ import annotations

import uuid
from datetime import date, datetime, time
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, Numeric, String, Text, Time, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import JSON, Uuid

from src.database.core import Base


class IdentifiedEntity(Base):
    __abstract__ = True
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class User(IdentifiedEntity):
    __tablename__ = "users"
    __table_args__ = (UniqueConstraint("email", name="uq_users_email"),)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(320), nullable=False)
    onboarding_complete: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    onboarding_draft: Mapped[dict | None] = mapped_column(JSON)
    nutrition_profile: Mapped[dict | None] = mapped_column(JSON)


class UserPreference(Base):
    __tablename__ = "user_preferences"
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    theme: Mapped[str] = mapped_column(String(16), default="light")
    locale: Mapped[str] = mapped_column(String(16), default="es-ES")
    units: Mapped[str] = mapped_column(String(16), default="metric")


class FoodCatalogItem(IdentifiedEntity):
    __tablename__ = "food_catalog_items"
    __table_args__ = (
        UniqueConstraint("source", "source_id", name="uq_food_catalog_source_identity"),
        CheckConstraint("catalogue_type IN ('generic', 'product')", name="ck_food_catalog_type"),
        CheckConstraint("quality_score BETWEEN 0 AND 100", name="ck_food_catalog_quality_score"),
        Index("ix_food_catalog_normalized_name", "normalized_name"),
        Index("ix_food_catalog_normalized_brand", "normalized_brand"),
        Index("ix_food_catalog_barcode", "barcode"),
    )
    source: Mapped[str] = mapped_column(String(32), nullable=False)
    source_id: Mapped[str] = mapped_column(String(128), nullable=False)
    barcode: Mapped[str | None] = mapped_column(String(32))
    image_url: Mapped[str | None] = mapped_column(String(2048))
    display_name: Mapped[str] = mapped_column(String(512), nullable=False)
    normalized_name: Mapped[str] = mapped_column(String(512), nullable=False)
    brand: Mapped[str | None] = mapped_column(String(256))
    normalized_brand: Mapped[str | None] = mapped_column(String(256))
    catalogue_type: Mapped[str] = mapped_column(String(16), default="generic", server_default="generic", nullable=False)
    variant_description: Mapped[str | None] = mapped_column(String(512))
    normalized_variant: Mapped[str | None] = mapped_column(String(512))
    quality_score: Mapped[int] = mapped_column(Integer, default=50, server_default="50", nullable=False)
    serving_description: Mapped[str | None] = mapped_column(String(256))
    serving_quantity: Mapped[Decimal | None] = mapped_column(Numeric(12, 3))
    serving_unit: Mapped[str | None] = mapped_column(String(32))
    calories_per_100g: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    protein_per_100g: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    carbohydrates_per_100g: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    fat_per_100g: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    fiber_per_100g: Mapped[Decimal | None] = mapped_column(Numeric(12, 3))
    sugars_per_100g: Mapped[Decimal | None] = mapped_column(Numeric(12, 3))
    source_metadata: Mapped[dict[str, object] | None] = mapped_column(JSON)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    portions: Mapped[list["FoodPortion"]] = relationship(
        back_populates="food",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="FoodPortion.label",
    )


class FoodPortion(IdentifiedEntity):
    __tablename__ = "food_portions"
    __table_args__ = (
        UniqueConstraint("food_catalog_item_id", "label", name="uq_food_portion_label"),
        CheckConstraint("amount_g > 0", name="ck_food_portion_positive_grams"),
        CheckConstraint(
            "default_quantity IS NULL OR (default_quantity > 0 AND default_quantity <= 10000)",
            name="ck_food_portion_positive_default_quantity",
        ),
    )
    food_catalog_item_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("food_catalog_items.id", ondelete="CASCADE"), nullable=False)
    label: Mapped[str] = mapped_column(String(128), nullable=False)
    unit: Mapped[str] = mapped_column(String(32), nullable=False, default="serving", server_default="serving")
    amount_g: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    default_quantity: Mapped[Decimal | None] = mapped_column(Numeric(12, 3))
    food: Mapped[FoodCatalogItem] = relationship(back_populates="portions")


class UserFood(IdentifiedEntity):
    __tablename__ = "user_foods"
    __table_args__ = (Index("ix_user_food_user_normalized_name", "user_id", "normalized_name"),)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    display_name: Mapped[str] = mapped_column(String(256), nullable=False)
    normalized_name: Mapped[str] = mapped_column(String(256), nullable=False)
    brand: Mapped[str | None] = mapped_column(String(256))
    normalized_brand: Mapped[str | None] = mapped_column(String(256))
    barcode: Mapped[str | None] = mapped_column(String(32))
    calories_per_100g: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    protein_per_100g: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    carbohydrates_per_100g: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    fat_per_100g: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    fiber_per_100g: Mapped[Decimal | None] = mapped_column(Numeric(12, 3))
    sugars_per_100g: Mapped[Decimal | None] = mapped_column(Numeric(12, 3))


class Meal(IdentifiedEntity):
    __tablename__ = "meals"
    __table_args__ = (Index("ix_meal_user_logged_at", "user_id", "logged_at"),)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    meal_type: Mapped[str] = mapped_column(String(32), nullable=False)
    logged_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)


class FoodEntry(IdentifiedEntity):
    __tablename__ = "food_entries"
    __table_args__ = (
        CheckConstraint(
            "food_catalog_item_id IS NULL OR user_food_id IS NULL",
            name="ck_food_entry_at_most_one_source",
        ),
        CheckConstraint("grams > 0 AND quantity > 0", name="ck_food_entry_positive_amount"),
        Index("ix_food_entry_meal_id", "meal_id"),
    )
    meal_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("meals.id", ondelete="CASCADE"), nullable=False)
    food_catalog_item_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("food_catalog_items.id", ondelete="SET NULL"))
    user_food_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("user_foods.id", ondelete="SET NULL"))
    food_name_snapshot: Mapped[str] = mapped_column(String(512), nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    unit: Mapped[str] = mapped_column(String(32), nullable=False)
    grams: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    calories_snapshot: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    protein_snapshot: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    carbohydrates_snapshot: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    fat_snapshot: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    fiber_snapshot: Mapped[Decimal | None] = mapped_column(Numeric(12, 3))
    sugars_snapshot: Mapped[Decimal | None] = mapped_column(Numeric(12, 3))


class FoodAlias(IdentifiedEntity):
    __tablename__ = "food_aliases"
    __table_args__ = (
        UniqueConstraint("user_id", "normalized_alias", name="uq_food_alias_user_value"),
        CheckConstraint(
            "(food_catalog_item_id IS NULL) <> (user_food_id IS NULL)",
            name="ck_food_alias_exactly_one_source",
        ),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    alias: Mapped[str] = mapped_column(String(256), nullable=False)
    normalized_alias: Mapped[str] = mapped_column(String(256), nullable=False)
    food_catalog_item_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("food_catalog_items.id", ondelete="CASCADE"))
    user_food_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("user_foods.id", ondelete="CASCADE"))


class UserFoodUsage(Base):
    __tablename__ = "user_food_usage"
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    food_catalog_item_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("food_catalog_items.id", ondelete="CASCADE"), primary_key=True)
    last_used_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    use_count: Mapped[int] = mapped_column(default=0, nullable=False)


class FoodFavorite(Base):
    __tablename__ = "food_favorites"
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    food_catalog_item_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("food_catalog_items.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Recipe(IdentifiedEntity):
    __tablename__ = "recipes"
    __table_args__ = (UniqueConstraint("user_id", "normalized_name", name="uq_recipe_user_normalized_name"),)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    normalized_name: Mapped[str] = mapped_column(String(60), nullable=False)
    meal_type: Mapped[str] = mapped_column(String(32), nullable=False)
    preferred_time: Mapped[time] = mapped_column(Time, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    use_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)


class RecipeItem(IdentifiedEntity):
    __tablename__ = "recipe_items"
    __table_args__ = (
        CheckConstraint(
            "food_catalog_item_id IS NULL OR user_food_id IS NULL",
            name="ck_recipe_item_at_most_one_source",
        ),
        CheckConstraint("grams > 0 AND quantity > 0", name="ck_recipe_item_positive_amount"),
        Index("ix_recipe_item_recipe_id", "recipe_id"),
    )
    recipe_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("recipes.id", ondelete="CASCADE"), nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    food_catalog_item_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("food_catalog_items.id", ondelete="SET NULL"))
    user_food_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("user_foods.id", ondelete="SET NULL"))
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    unit: Mapped[str] = mapped_column(String(32), nullable=False)
    grams: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)


class NutritionGoal(IdentifiedEntity):
    __tablename__ = "nutrition_goals"
    __table_args__ = (
        UniqueConstraint("user_id", "effective_from", name="uq_nutrition_goal_version"),
        CheckConstraint("source IN ('plan', 'weekly', 'manual')", name="ck_nutrition_goal_source"),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    effective_from: Mapped[date] = mapped_column(Date, nullable=False)
    # De dónde sale esta versión: el plan calculado, su recalculado semanal o los objetivos escritos a mano.
    # Solo las dos primeras se recalculan cada semana. Las más antiguas no lo dicen (null) y cuentan como a mano.
    source: Mapped[str | None] = mapped_column(String(16))
    calories: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    protein: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    carbohydrates: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    fat: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    fiber: Mapped[Decimal | None] = mapped_column(Numeric(12, 3))


class WeightEntry(IdentifiedEntity):
    __tablename__ = "weight_entries"
    __table_args__ = (
        UniqueConstraint("user_id", "measured_on", name="uq_weight_entry_day"),
        CheckConstraint("body_fat_pct > 0 AND body_fat_pct < 100", name="ck_weight_entry_body_fat"),
        CheckConstraint("body_water_pct > 0 AND body_water_pct < 100", name="ck_weight_entry_body_water"),
        CheckConstraint("muscle_pct > 0 AND muscle_pct < 100", name="ck_weight_entry_muscle"),
        CheckConstraint("bone_kg > 0 AND bone_kg < 30", name="ck_weight_entry_bone"),
        CheckConstraint("bmr_kcal > 0 AND bmr_kcal < 10000", name="ck_weight_entry_bmr"),
        CheckConstraint("amr_kcal > 0 AND amr_kcal < 20000", name="ck_weight_entry_amr"),
        CheckConstraint("source = 'health'", name="ck_weight_entry_source"),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    measured_on: Mapped[date] = mapped_column(Date, nullable=False)
    weight_kg: Mapped[Decimal] = mapped_column(Numeric(8, 3), nullable=False)
    # Composición de la báscula, todo opcional: porcentajes, hueso en kg y gastos que calcula la báscula.
    body_fat_pct: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    body_water_pct: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    muscle_pct: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    bone_kg: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    bmr_kcal: Mapped[int | None] = mapped_column(Integer)
    amr_kcal: Mapped[int | None] = mapped_column(Integer)
    # «health»: el peso y la grasa llegaron de Salud y los escribe la API de OpenGains (apps/api/src/salud.ts).
    source: Mapped[str | None] = mapped_column(String(16))


class WeightGoal(IdentifiedEntity):
    __tablename__ = "weight_goals"
    __table_args__ = (UniqueConstraint("user_id", "effective_from", name="uq_weight_goal_version"),)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    target_weight_kg: Mapped[Decimal] = mapped_column(Numeric(8, 3), nullable=False)
    effective_from: Mapped[date] = mapped_column(Date, nullable=False)


class FoodImportBatch(IdentifiedEntity):
    __tablename__ = "food_import_batches"
    source: Mapped[str] = mapped_column(String(32), nullable=False)
    source_version: Mapped[str] = mapped_column(String(128), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    records_read: Mapped[int] = mapped_column(default=0, nullable=False)
    records_imported: Mapped[int] = mapped_column(default=0, nullable=False)
    records_rejected: Mapped[int] = mapped_column(default=0, nullable=False)
