"""Esquema inicial de la comida.

Una migración publicada no se edita: los cambios van en otra, detrás de esta.
"""
from alembic import op

revision = "b4d8f2a6c910"
down_revision = None
branch_labels = None
depends_on = None

ESQUEMA = """
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;
CREATE TABLE food_aliases (
    user_id uuid NOT NULL,
    alias character varying(256) NOT NULL,
    normalized_alias character varying(256) NOT NULL,
    food_catalog_item_id uuid,
    user_food_id uuid,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT ck_food_alias_exactly_one_source CHECK (((food_catalog_item_id IS NULL) <> (user_food_id IS NULL)))
);
CREATE TABLE food_catalog_items (
    source character varying(32) NOT NULL,
    source_id character varying(128) NOT NULL,
    barcode character varying(32),
    display_name character varying(512) NOT NULL,
    normalized_name character varying(512) NOT NULL,
    brand character varying(256),
    normalized_brand character varying(256),
    serving_description character varying(256),
    serving_quantity numeric(12,3),
    serving_unit character varying(32),
    calories_per_100g numeric(12,3) NOT NULL,
    protein_per_100g numeric(12,3) NOT NULL,
    carbohydrates_per_100g numeric(12,3) NOT NULL,
    fat_per_100g numeric(12,3) NOT NULL,
    fiber_per_100g numeric(12,3),
    sugars_per_100g numeric(12,3),
    source_metadata json,
    is_active boolean NOT NULL,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    catalogue_type character varying(16) DEFAULT 'product'::character varying NOT NULL,
    variant_description character varying(512),
    normalized_variant character varying(512),
    quality_score integer DEFAULT 50 NOT NULL,
    image_url character varying(2048),
    CONSTRAINT ck_food_catalog_quality_score CHECK (((quality_score >= 0) AND (quality_score <= 100))),
    CONSTRAINT ck_food_catalog_type CHECK (((catalogue_type)::text = ANY ((ARRAY['generic'::character varying, 'product'::character varying])::text[])))
);
CREATE TABLE food_entries (
    meal_id uuid NOT NULL,
    food_catalog_item_id uuid,
    user_food_id uuid,
    food_name_snapshot character varying(512) NOT NULL,
    quantity numeric(12,3) NOT NULL,
    unit character varying(32) NOT NULL,
    grams numeric(12,3) NOT NULL,
    calories_snapshot numeric(12,3) NOT NULL,
    protein_snapshot numeric(12,3) NOT NULL,
    carbohydrates_snapshot numeric(12,3) NOT NULL,
    fat_snapshot numeric(12,3) NOT NULL,
    fiber_snapshot numeric(12,3),
    sugars_snapshot numeric(12,3),
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT ck_food_entry_at_most_one_source CHECK (((food_catalog_item_id IS NULL) OR (user_food_id IS NULL))),
    CONSTRAINT ck_food_entry_positive_amount CHECK (((grams > (0)::numeric) AND (quantity > (0)::numeric)))
);
CREATE TABLE food_favorites (
    user_id uuid NOT NULL,
    food_catalog_item_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE food_import_batches (
    source character varying(32) NOT NULL,
    source_version character varying(128) NOT NULL,
    status character varying(32) NOT NULL,
    started_at timestamp with time zone NOT NULL,
    completed_at timestamp with time zone,
    records_read integer NOT NULL,
    records_imported integer NOT NULL,
    records_rejected integer NOT NULL,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE food_portions (
    food_catalog_item_id uuid NOT NULL,
    label character varying(128) NOT NULL,
    amount_g numeric(12,3) NOT NULL,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    unit character varying(32) DEFAULT 'serving'::character varying NOT NULL,
    default_quantity numeric(12,3),
    CONSTRAINT ck_food_portion_positive_default_quantity CHECK (((default_quantity IS NULL) OR ((default_quantity > (0)::numeric) AND (default_quantity <= (10000)::numeric)))),
    CONSTRAINT ck_food_portion_positive_grams CHECK ((amount_g > (0)::numeric))
);
CREATE TABLE meals (
    user_id uuid NOT NULL,
    meal_type character varying(32) NOT NULL,
    logged_at timestamp with time zone NOT NULL,
    notes text,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE nutrition_goals (
    user_id uuid NOT NULL,
    effective_from date NOT NULL,
    calories numeric(12,3) NOT NULL,
    protein numeric(12,3) NOT NULL,
    carbohydrates numeric(12,3) NOT NULL,
    fat numeric(12,3) NOT NULL,
    fiber numeric(12,3),
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    source character varying(16),
    CONSTRAINT ck_nutrition_goal_source CHECK (((source)::text = ANY ((ARRAY['plan'::character varying, 'weekly'::character varying, 'manual'::character varying])::text[])))
);
CREATE TABLE recipe_items (
    recipe_id uuid NOT NULL,
    food_catalog_item_id uuid,
    user_food_id uuid,
    quantity numeric(12,3) NOT NULL,
    unit character varying(32) NOT NULL,
    grams numeric(12,3) NOT NULL,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    CONSTRAINT ck_recipe_item_at_most_one_source CHECK (((food_catalog_item_id IS NULL) OR (user_food_id IS NULL))),
    CONSTRAINT ck_recipe_item_positive_amount CHECK (((grams > (0)::numeric) AND (quantity > (0)::numeric)))
);
CREATE TABLE recipes (
    user_id uuid NOT NULL,
    name character varying(60) NOT NULL,
    normalized_name character varying(60) NOT NULL,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    meal_type character varying(32) NOT NULL,
    preferred_time time without time zone NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used_at timestamp with time zone,
    use_count integer DEFAULT 0 NOT NULL
);
CREATE TABLE user_food_usage (
    user_id uuid NOT NULL,
    food_catalog_item_id uuid NOT NULL,
    last_used_at timestamp with time zone NOT NULL,
    use_count integer NOT NULL
);
CREATE TABLE user_foods (
    user_id uuid NOT NULL,
    display_name character varying(256) NOT NULL,
    normalized_name character varying(256) NOT NULL,
    barcode character varying(32),
    calories_per_100g numeric(12,3) NOT NULL,
    protein_per_100g numeric(12,3) NOT NULL,
    carbohydrates_per_100g numeric(12,3) NOT NULL,
    fat_per_100g numeric(12,3) NOT NULL,
    fiber_per_100g numeric(12,3),
    sugars_per_100g numeric(12,3),
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    brand character varying(256),
    normalized_brand character varying(256)
);
CREATE TABLE user_preferences (
    user_id uuid NOT NULL,
    theme character varying(16) DEFAULT 'light'::character varying NOT NULL,
    locale character varying(16) NOT NULL,
    units character varying(16) NOT NULL
);
CREATE TABLE users (
    display_name character varying(120) NOT NULL,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    onboarding_complete boolean DEFAULT false NOT NULL,
    onboarding_draft json,
    nutrition_profile json,
    email character varying(320) NOT NULL
);
CREATE TABLE weight_entries (
    user_id uuid NOT NULL,
    measured_on date NOT NULL,
    weight_kg numeric(8,3) NOT NULL,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    body_fat_pct numeric(5,2),
    body_water_pct numeric(5,2),
    muscle_pct numeric(5,2),
    bone_kg numeric(5,2),
    bmr_kcal integer,
    amr_kcal integer,
    source character varying(16),
    CONSTRAINT ck_weight_entry_amr CHECK (((amr_kcal > 0) AND (amr_kcal < 20000))),
    CONSTRAINT ck_weight_entry_bmr CHECK (((bmr_kcal > 0) AND (bmr_kcal < 10000))),
    CONSTRAINT ck_weight_entry_body_fat CHECK (((body_fat_pct > (0)::numeric) AND (body_fat_pct < (100)::numeric))),
    CONSTRAINT ck_weight_entry_body_water CHECK (((body_water_pct > (0)::numeric) AND (body_water_pct < (100)::numeric))),
    CONSTRAINT ck_weight_entry_bone CHECK (((bone_kg > (0)::numeric) AND (bone_kg < (30)::numeric))),
    CONSTRAINT ck_weight_entry_muscle CHECK (((muscle_pct > (0)::numeric) AND (muscle_pct < (100)::numeric))),
    CONSTRAINT ck_weight_entry_source CHECK (((source)::text = 'health'::text))
);
CREATE TABLE weight_goals (
    user_id uuid NOT NULL,
    target_weight_kg numeric(8,3) NOT NULL,
    effective_from date NOT NULL,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
ALTER TABLE ONLY food_aliases
    ADD CONSTRAINT food_aliases_pkey PRIMARY KEY (id);
ALTER TABLE ONLY food_catalog_items
    ADD CONSTRAINT food_catalog_items_pkey PRIMARY KEY (id);
ALTER TABLE ONLY food_entries
    ADD CONSTRAINT food_entries_pkey PRIMARY KEY (id);
ALTER TABLE ONLY food_favorites
    ADD CONSTRAINT food_favorites_pkey PRIMARY KEY (user_id, food_catalog_item_id);
ALTER TABLE ONLY food_import_batches
    ADD CONSTRAINT food_import_batches_pkey PRIMARY KEY (id);
ALTER TABLE ONLY food_portions
    ADD CONSTRAINT food_portions_pkey PRIMARY KEY (id);
ALTER TABLE ONLY meals
    ADD CONSTRAINT meals_pkey PRIMARY KEY (id);
ALTER TABLE ONLY nutrition_goals
    ADD CONSTRAINT nutrition_goals_pkey PRIMARY KEY (id);
ALTER TABLE ONLY recipe_items
    ADD CONSTRAINT recipe_items_pkey PRIMARY KEY (id);
ALTER TABLE ONLY recipes
    ADD CONSTRAINT recipes_pkey PRIMARY KEY (id);
ALTER TABLE ONLY food_aliases
    ADD CONSTRAINT uq_food_alias_user_value UNIQUE (user_id, normalized_alias);
ALTER TABLE ONLY food_catalog_items
    ADD CONSTRAINT uq_food_catalog_source_identity UNIQUE (source, source_id);
ALTER TABLE ONLY food_portions
    ADD CONSTRAINT uq_food_portion_label UNIQUE (food_catalog_item_id, label);
ALTER TABLE ONLY nutrition_goals
    ADD CONSTRAINT uq_nutrition_goal_version UNIQUE (user_id, effective_from);
ALTER TABLE ONLY recipes
    ADD CONSTRAINT uq_recipe_user_normalized_name UNIQUE (user_id, normalized_name);
ALTER TABLE ONLY users
    ADD CONSTRAINT uq_users_email UNIQUE (email);
ALTER TABLE ONLY weight_entries
    ADD CONSTRAINT uq_weight_entry_day UNIQUE (user_id, measured_on);
ALTER TABLE ONLY weight_goals
    ADD CONSTRAINT uq_weight_goal_version UNIQUE (user_id, effective_from);
ALTER TABLE ONLY user_food_usage
    ADD CONSTRAINT user_food_usage_pkey PRIMARY KEY (user_id, food_catalog_item_id);
ALTER TABLE ONLY user_foods
    ADD CONSTRAINT user_foods_pkey PRIMARY KEY (id);
ALTER TABLE ONLY user_preferences
    ADD CONSTRAINT user_preferences_pkey PRIMARY KEY (user_id);
ALTER TABLE ONLY users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);
ALTER TABLE ONLY weight_entries
    ADD CONSTRAINT weight_entries_pkey PRIMARY KEY (id);
ALTER TABLE ONLY weight_goals
    ADD CONSTRAINT weight_goals_pkey PRIMARY KEY (id);
CREATE INDEX ix_food_catalog_barcode ON food_catalog_items USING btree (barcode);
CREATE INDEX ix_food_catalog_brand_trgm ON food_catalog_items USING gin (normalized_brand gin_trgm_ops);
CREATE INDEX ix_food_catalog_name_trgm ON food_catalog_items USING gin (normalized_name gin_trgm_ops);
CREATE INDEX ix_food_catalog_normalized_brand ON food_catalog_items USING btree (normalized_brand);
CREATE INDEX ix_food_catalog_normalized_name ON food_catalog_items USING btree (normalized_name);
CREATE INDEX ix_food_catalog_variant_trgm ON food_catalog_items USING gin (normalized_variant gin_trgm_ops);
CREATE INDEX ix_food_entry_meal_id ON food_entries USING btree (meal_id);
CREATE INDEX ix_meal_user_logged_at ON meals USING btree (user_id, logged_at);
CREATE INDEX ix_recipe_item_recipe_id ON recipe_items USING btree (recipe_id);
CREATE INDEX ix_user_food_user_normalized_name ON user_foods USING btree (user_id, normalized_name);
ALTER TABLE ONLY food_aliases
    ADD CONSTRAINT food_aliases_food_catalog_item_id_fkey FOREIGN KEY (food_catalog_item_id) REFERENCES food_catalog_items(id) ON DELETE CASCADE;
ALTER TABLE ONLY food_aliases
    ADD CONSTRAINT food_aliases_user_food_id_fkey FOREIGN KEY (user_food_id) REFERENCES user_foods(id) ON DELETE CASCADE;
ALTER TABLE ONLY food_aliases
    ADD CONSTRAINT food_aliases_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE ONLY food_entries
    ADD CONSTRAINT food_entries_food_catalog_item_id_fkey FOREIGN KEY (food_catalog_item_id) REFERENCES food_catalog_items(id) ON DELETE SET NULL;
ALTER TABLE ONLY food_entries
    ADD CONSTRAINT food_entries_meal_id_fkey FOREIGN KEY (meal_id) REFERENCES meals(id) ON DELETE CASCADE;
ALTER TABLE ONLY food_entries
    ADD CONSTRAINT food_entries_user_food_id_fkey FOREIGN KEY (user_food_id) REFERENCES user_foods(id) ON DELETE SET NULL;
ALTER TABLE ONLY food_favorites
    ADD CONSTRAINT food_favorites_food_catalog_item_id_fkey FOREIGN KEY (food_catalog_item_id) REFERENCES food_catalog_items(id) ON DELETE CASCADE;
ALTER TABLE ONLY food_favorites
    ADD CONSTRAINT food_favorites_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE ONLY food_portions
    ADD CONSTRAINT food_portions_food_catalog_item_id_fkey FOREIGN KEY (food_catalog_item_id) REFERENCES food_catalog_items(id) ON DELETE CASCADE;
ALTER TABLE ONLY meals
    ADD CONSTRAINT meals_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE ONLY nutrition_goals
    ADD CONSTRAINT nutrition_goals_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE ONLY recipe_items
    ADD CONSTRAINT recipe_items_food_catalog_item_id_fkey FOREIGN KEY (food_catalog_item_id) REFERENCES food_catalog_items(id) ON DELETE SET NULL;
ALTER TABLE ONLY recipe_items
    ADD CONSTRAINT recipe_items_recipe_id_fkey FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE;
ALTER TABLE ONLY recipe_items
    ADD CONSTRAINT recipe_items_user_food_id_fkey FOREIGN KEY (user_food_id) REFERENCES user_foods(id) ON DELETE SET NULL;
ALTER TABLE ONLY recipes
    ADD CONSTRAINT recipes_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE ONLY user_food_usage
    ADD CONSTRAINT user_food_usage_food_catalog_item_id_fkey FOREIGN KEY (food_catalog_item_id) REFERENCES food_catalog_items(id) ON DELETE CASCADE;
ALTER TABLE ONLY user_food_usage
    ADD CONSTRAINT user_food_usage_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE ONLY user_foods
    ADD CONSTRAINT user_foods_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE ONLY user_preferences
    ADD CONSTRAINT user_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE ONLY weight_entries
    ADD CONSTRAINT weight_entries_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE ONLY weight_goals
    ADD CONSTRAINT weight_goals_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
"""


def upgrade() -> None:
    # Sin los «:» de los tipos de Postgres convertidos en parámetros.
    op.get_bind().exec_driver_sql(ESQUEMA)


def downgrade() -> None:
    raise NotImplementedError("Para volver atrás, restaura una copia.")
