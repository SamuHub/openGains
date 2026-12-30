// Generado por scripts/tipos-nutricion.mjs desde el OpenAPI de apps/nutricion. No editar a mano.

export interface paths {
    "/foods/aliases": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create Alias */
        post: operations["create_alias_foods_aliases_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/foods/barcodes/{barcode}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Barcode Lookup */
        get: operations["barcode_lookup_foods_barcodes__barcode__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/foods/custom": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Custom */
        get: operations["list_custom_foods_custom_get"];
        put?: never;
        /** Create Custom */
        post: operations["create_custom_foods_custom_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/foods/custom/{food_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Update Custom */
        put: operations["update_custom_foods_custom__food_id__put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/foods/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resolve */
        post: operations["resolve_foods_resolve_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/foods/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Search */
        get: operations["search_foods_search_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/goals": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Save */
        put: operations["save_goals_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/goals/current": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Current */
        get: operations["current_goals_current_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Health */
        get: operations["health_health_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/meals": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List For Day */
        get: operations["list_for_day_meals_get"];
        put?: never;
        /** Create */
        post: operations["create_meals_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/meals/{meal_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get One */
        get: operations["get_one_meals__meal_id__get"];
        /** Update */
        put: operations["update_meals__meal_id__put"];
        post?: never;
        /** Delete */
        delete: operations["delete_meals__meal_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/onboarding": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** State */
        get: operations["state_onboarding_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/onboarding/calculate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Calculate */
        post: operations["calculate_onboarding_calculate_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/onboarding/complete": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Complete */
        post: operations["complete_onboarding_complete_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/onboarding/correction": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Correction */
        post: operations["correction_onboarding_correction_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/onboarding/draft": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Draft */
        put: operations["draft_onboarding_draft_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/onboarding/weekly": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Weekly */
        post: operations["weekly_onboarding_weekly_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/progress/calories": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Calories */
        get: operations["calories_progress_calories_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/progress/streak": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Streak */
        get: operations["streak_progress_streak_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/progress/summary": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Summary */
        get: operations["summary_progress_summary_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/ready": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Ready */
        get: operations["ready_ready_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recipes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List For User */
        get: operations["list_for_user_recipes_get"];
        put?: never;
        /** Create */
        post: operations["create_recipes_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recipes/{recipe_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get One */
        get: operations["get_one_recipes__recipe_id__get"];
        /** Update */
        put: operations["update_recipes__recipe_id__put"];
        post?: never;
        /** Remove */
        delete: operations["remove_recipes__recipe_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recipes/{recipe_id}/name": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Rename */
        patch: operations["rename_recipes__recipe_id__name_patch"];
        trace?: never;
    };
    "/recipes/{recipe_id}/use": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Use */
        post: operations["use_recipes__recipe_id__use_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recipes/from-meal": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create From Log */
        post: operations["create_from_log_recipes_from_meal_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/users/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Me */
        get: operations["me_users_me_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Rename */
        patch: operations["rename_users_me_patch"];
        trace?: never;
    };
    "/weight": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List For User */
        get: operations["list_for_user_weight_get"];
        /** Save */
        put: operations["save_weight_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/weight/goal": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Current Goal */
        get: operations["current_goal_weight_goal_get"];
        /** Save Goal */
        put: operations["save_goal_weight_goal_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** AutomaticPlan */
        AutomaticPlan: {
            /** Active */
            active: boolean;
            /**
             * Correction Kcal
             * @default 0
             */
            correction_kcal: number;
            /** Correction Reviewed On */
            correction_reviewed_on?: string | null;
            weekly?: components["schemas"]["WeeklyState"] | null;
        };
        /** CalculatedPlan */
        CalculatedPlan: {
            goals: components["schemas"]["PlanGoals-Output"];
            /** Maintenance Calories */
            maintenance_calories: string;
            /** Resting Calories */
            resting_calories: string;
        };
        /** CalculationProfile */
        "CalculationProfile-Input": {
            /**
             * Activity
             * @enum {string}
             */
            activity: "sitting" | "standing" | "physical";
            /** Adjustment */
            adjustment: number | string;
            /** Age */
            age: number;
            /**
             * Equation
             * @enum {string}
             */
            equation: "male" | "female";
            /** Height Cm */
            height_cm: number | string;
            /**
             * Objective
             * @enum {string}
             */
            objective: "lose" | "maintain" | "gain";
            /** Target Weight Kg */
            target_weight_kg?: number | string | null;
            /**
             * Trainings Per Week
             * @default 0
             */
            trainings_per_week: number;
            /** Weight Kg */
            weight_kg: number | string;
        };
        /** CalculationProfile */
        "CalculationProfile-Output": {
            /**
             * Activity
             * @enum {string}
             */
            activity: "sitting" | "standing" | "physical";
            /** Adjustment */
            adjustment: string;
            /** Age */
            age: number;
            /**
             * Equation
             * @enum {string}
             */
            equation: "male" | "female";
            /** Height Cm */
            height_cm: string;
            /**
             * Objective
             * @enum {string}
             */
            objective: "lose" | "maintain" | "gain";
            /** Target Weight Kg */
            target_weight_kg?: string | null;
            /**
             * Trainings Per Week
             * @default 0
             */
            trainings_per_week: number;
            /** Weight Kg */
            weight_kg: string;
        };
        /** CalculationRequest */
        CalculationRequest: {
            /**
             * Activity
             * @enum {string}
             */
            activity: "sitting" | "standing" | "physical";
            /** Adjustment */
            adjustment: number | string;
            /** Age */
            age: number;
            /**
             * Equation
             * @enum {string}
             */
            equation: "male" | "female";
            /** Height Cm */
            height_cm: number | string;
            /** Measured Maintenance */
            measured_maintenance?: number | string | null;
            /**
             * Objective
             * @enum {string}
             */
            objective: "lose" | "maintain" | "gain";
            /** Target Weight Kg */
            target_weight_kg?: number | string | null;
            /**
             * Trainings Per Week
             * @default 0
             */
            trainings_per_week: number;
            /** Weight Kg */
            weight_kg: number | string;
        };
        /** CompleteOnboarding */
        CompleteOnboarding: {
            /**
             * Effective From
             * Format: date
             */
            effective_from: string;
            goals: components["schemas"]["PlanGoals-Input"];
            /** Maintenance Calories */
            maintenance_calories?: number | string | null;
            /**
             * Mode
             * @enum {string}
             */
            mode: "calculate" | "manual";
            profile?: components["schemas"]["CalculationProfile-Input"] | null;
        };
        /** CorrectionRequest */
        CorrectionRequest: {
            /** Delta Kcal */
            delta_kcal: number;
            /**
             * Effective From
             * Format: date
             */
            effective_from: string;
        };
        /** CreateMealRequest */
        CreateMealRequest: {
            /** Id */
            id?: string | null;
            /** Items */
            items: components["schemas"]["MealItemRequest"][];
            /**
             * Logged At
             * Format: date-time
             */
            logged_at: string;
            /**
             * Meal Type
             * @enum {string}
             */
            meal_type: "breakfast" | "lunch" | "snack" | "dinner";
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** CustomFoodRequest */
        CustomFoodRequest: {
            /** Barcode */
            barcode?: string | null;
            /** Brand */
            brand?: string | null;
            /** Calories Per 100G */
            calories_per_100g: number | string;
            /** Carbohydrates Per 100G */
            carbohydrates_per_100g: number | string;
            /** Display Name */
            display_name: string;
            /** Fat Per 100G */
            fat_per_100g: number | string;
            /** Fiber Per 100G */
            fiber_per_100g?: number | string | null;
            /** Protein Per 100G */
            protein_per_100g: number | string;
            /** Sugars Per 100G */
            sugars_per_100g?: number | string | null;
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** DayMealsResponse */
        DayMealsResponse: {
            /** Calories */
            calories: string;
            /** Carbohydrates */
            carbohydrates: string;
            /** Fat */
            fat: string;
            /** Meals */
            meals: components["schemas"]["MealListItem"][];
            /** Protein */
            protein: string;
        };
        /** DisplayNameRequest */
        DisplayNameRequest: {
            /** Display Name */
            display_name: string;
        };
        /** DraftGoals */
        "DraftGoals-Input": {
            /** Calories */
            calories?: number | string | "" | null;
            /** Carbohydrates */
            carbohydrates?: number | string | "" | null;
            /** Fat */
            fat?: number | string | "" | null;
            /** Fiber */
            fiber?: number | string | "" | null;
            /** Protein */
            protein?: number | string | "" | null;
        };
        /** DraftGoals */
        "DraftGoals-Output": {
            /** Calories */
            calories?: string | "" | null;
            /** Carbohydrates */
            carbohydrates?: string | "" | null;
            /** Fat */
            fat?: string | "" | null;
            /** Fiber */
            fiber?: string | "" | null;
            /** Protein */
            protein?: string | "" | null;
        };
        /** FoodAliasRequest */
        FoodAliasRequest: {
            /** Alias */
            alias: string;
            /** Food Catalog Item Id */
            food_catalog_item_id?: string | null;
            /** User Food Id */
            user_food_id?: string | null;
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** FoodCandidate */
        FoodCandidate: {
            /** Barcode */
            barcode?: string | null;
            /** Brand */
            brand?: string | null;
            /** Calories Per 100G */
            calories_per_100g: string;
            /** Carbohydrates Per 100G */
            carbohydrates_per_100g: string;
            /**
             * Catalogue Type
             * @default generic
             * @enum {string}
             */
            catalogue_type: "generic" | "product" | "custom";
            /** Display Name */
            display_name: string;
            /** Fat Per 100G */
            fat_per_100g: string;
            /** Fiber Per 100G */
            fiber_per_100g?: string | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Image Url */
            image_url?: string | null;
            /**
             * Kind
             * @enum {string}
             */
            kind: "catalogue" | "user_food";
            /** Portions */
            portions?: components["schemas"]["FoodPortionCandidate"][];
            /** Protein Per 100G */
            protein_per_100g: string;
            /** Serving Description */
            serving_description?: string | null;
            /** Source */
            source?: string | null;
            /** Sugars Per 100G */
            sugars_per_100g?: string | null;
            /** Variant Description */
            variant_description?: string | null;
        };
        /** FoodPortionCandidate */
        FoodPortionCandidate: {
            /** Default Quantity */
            default_quantity?: string | null;
            /** Grams Per Unit */
            grams_per_unit: string;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Label */
            label: string;
            /** Unit */
            unit: string;
        };
        /** FoodResolutionRequest */
        FoodResolutionRequest: {
            /** Query */
            query: string;
            /** User Id */
            user_id?: string | null;
        };
        /** FoodResolutionResponse */
        FoodResolutionResponse: {
            /** Candidates */
            candidates?: components["schemas"]["FoodCandidate"][];
            food?: components["schemas"]["FoodCandidate"] | null;
            /** Query */
            query: string;
            /**
             * Status
             * @enum {string}
             */
            status: "resolved" | "ambiguous" | "not_found";
        };
        /** FoodSearchGroup */
        FoodSearchGroup: {
            /** Brand */
            brand?: string | null;
            /** Candidate Count */
            candidate_count: number;
            /** Candidates */
            candidates: components["schemas"]["FoodCandidate"][];
            /** Display Name */
            display_name: string;
            /**
             * Has More
             * @default false
             */
            has_more: boolean;
            /** Key */
            key: string;
        };
        /** FoodSearchResponse */
        FoodSearchResponse: {
            /** Groups */
            groups: components["schemas"]["FoodSearchGroup"][];
            /** Next Cursor */
            next_cursor?: string | null;
            /** Query */
            query: string;
            /** Results */
            results: components["schemas"]["FoodCandidate"][];
        };
        /** GoalRequest */
        GoalRequest: {
            /** Calories */
            calories: number | string;
            /** Carbohydrates */
            carbohydrates: number | string;
            /**
             * Effective From
             * Format: date
             */
            effective_from: string;
            /** Fat */
            fat: number | string;
            /** Fiber */
            fiber?: number | string | null;
            /** Protein */
            protein: number | string;
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** GoalResponse */
        GoalResponse: {
            /** Calories */
            calories: string;
            /** Carbohydrates */
            carbohydrates: string;
            /**
             * Effective From
             * Format: date
             */
            effective_from: string;
            /** Fat */
            fat: string;
            /** Fiber */
            fiber?: string | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Protein */
            protein: string;
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** HealthResponse */
        HealthResponse: {
            /** Status */
            status: string;
        };
        /** HTTPValidationError */
        HTTPValidationError: {
            /** Detail */
            detail?: components["schemas"]["ValidationError"][];
        };
        /** MealDetailResponse */
        MealDetailResponse: {
            /** Calories */
            calories: string;
            /** Carbohydrates */
            carbohydrates: string;
            /** Fat */
            fat: string;
            /** Food Names */
            food_names?: string[];
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Item Count */
            item_count: number;
            /** Items */
            items: components["schemas"]["MealEntryResponse"][];
            /**
             * Logged At
             * Format: date-time
             */
            logged_at: string;
            /**
             * Meal Type
             * @enum {string}
             */
            meal_type: "breakfast" | "lunch" | "snack" | "dinner";
            /** Preview Image Url */
            preview_image_url?: string | null;
            /** Protein */
            protein: string;
        };
        /** MealEntryResponse */
        MealEntryResponse: {
            /** Brand */
            brand?: string | null;
            /** Calories */
            calories: string;
            /** Carbohydrates */
            carbohydrates: string;
            /** Catalogue Type */
            catalogue_type?: ("generic" | "product" | "custom") | null;
            /** Fat */
            fat: string;
            /** Fiber */
            fiber?: string | null;
            /** Food Catalog Item Id */
            food_catalog_item_id?: string | null;
            /** Food Name */
            food_name: string;
            /** Grams */
            grams: string;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Image Url */
            image_url?: string | null;
            /** Portions */
            portions?: components["schemas"]["FoodPortionCandidate"][];
            /** Protein */
            protein: string;
            /** Quantity */
            quantity: string;
            /** Sugars */
            sugars?: string | null;
            /** Unit */
            unit: string;
            /** User Food Id */
            user_food_id?: string | null;
        };
        /** MealItemRequest */
        MealItemRequest: {
            /** Entry Id */
            entry_id?: string | null;
            /** Food Catalog Item Id */
            food_catalog_item_id?: string | null;
            /** Grams */
            grams: number | string;
            /** Portion Id */
            portion_id?: string | null;
            /** Quantity */
            quantity: number | string;
            /** Unit */
            unit: string;
            /** User Food Id */
            user_food_id?: string | null;
        };
        /** MealListItem */
        MealListItem: {
            /** Calories */
            calories: string;
            /** Carbohydrates */
            carbohydrates: string;
            /** Fat */
            fat: string;
            /** Food Names */
            food_names?: string[];
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Item Count */
            item_count: number;
            /**
             * Logged At
             * Format: date-time
             */
            logged_at: string;
            /**
             * Meal Type
             * @enum {string}
             */
            meal_type: "breakfast" | "lunch" | "snack" | "dinner";
            /** Preview Image Url */
            preview_image_url?: string | null;
            /** Protein */
            protein: string;
        };
        /** OnboardingDraft */
        "OnboardingDraft-Input": {
            /** Activity */
            activity?: ("sitting" | "standing" | "physical") | null;
            /** Adjustment */
            adjustment?: number | string | null;
            /** Age */
            age?: number | null;
            /** Equation */
            equation?: ("male" | "female") | null;
            goals?: components["schemas"]["DraftGoals-Input"] | null;
            /** Height Cm */
            height_cm?: number | string | null;
            /** Mode */
            mode?: ("calculate" | "manual") | null;
            /** Objective */
            objective?: ("lose" | "maintain" | "gain") | null;
            /**
             * Step
             * @default mode
             * @enum {string}
             */
            step: "mode" | "objective" | "adjustment" | "age" | "equation" | "height" | "weight" | "activity" | "training" | "summary";
            /** Target Weight Kg */
            target_weight_kg?: number | string | null;
            /** Trainings Per Week */
            trainings_per_week?: number | null;
            /** Weight Kg */
            weight_kg?: number | string | null;
        };
        /** OnboardingDraft */
        "OnboardingDraft-Output": {
            /** Activity */
            activity?: ("sitting" | "standing" | "physical") | null;
            /** Adjustment */
            adjustment?: string | null;
            /** Age */
            age?: number | null;
            /** Equation */
            equation?: ("male" | "female") | null;
            goals?: components["schemas"]["DraftGoals-Output"] | null;
            /** Height Cm */
            height_cm?: string | null;
            /** Mode */
            mode?: ("calculate" | "manual") | null;
            /** Objective */
            objective?: ("lose" | "maintain" | "gain") | null;
            /**
             * Step
             * @default mode
             * @enum {string}
             */
            step: "mode" | "objective" | "adjustment" | "age" | "equation" | "height" | "weight" | "activity" | "training" | "summary";
            /** Target Weight Kg */
            target_weight_kg?: string | null;
            /** Trainings Per Week */
            trainings_per_week?: number | null;
            /** Weight Kg */
            weight_kg?: string | null;
        };
        /** OnboardingState */
        OnboardingState: {
            automatic?: components["schemas"]["AutomaticPlan"] | null;
            draft: components["schemas"]["OnboardingDraft-Output"] | null;
            profile: components["schemas"]["CalculationProfile-Output"] | null;
        };
        /** PlanGoals */
        "PlanGoals-Input": {
            /** Calories */
            calories: number | string;
            /** Carbohydrates */
            carbohydrates: number | string;
            /** Fat */
            fat: number | string;
            /**
             * Fiber
             * @default 30
             */
            fiber: number | string | null;
            /** Protein */
            protein: number | string;
        };
        /** PlanGoals */
        "PlanGoals-Output": {
            /** Calories */
            calories: string;
            /** Carbohydrates */
            carbohydrates: string;
            /** Fat */
            fat: string;
            /**
             * Fiber
             * @default 30
             */
            fiber: string | null;
            /** Protein */
            protein: string;
        };
        /** ProgressDay */
        ProgressDay: {
            /** Calorie Goal */
            calorie_goal?: string | null;
            /** Calories */
            calories: string;
            /**
             * Carbohydrates
             * @default 0
             */
            carbohydrates: string;
            /**
             * Day
             * Format: date
             */
            day: string;
            /**
             * Fat
             * @default 0
             */
            fat: string;
            /** Protein */
            protein: string;
        };
        /** ProgressSummary */
        ProgressSummary: {
            /** Adherence Percent */
            adherence_percent?: string | null;
            /** Average Calories */
            average_calories?: string | null;
            /** Average Protein */
            average_protein?: string | null;
            /** Calorie Goal Tolerance */
            calorie_goal_tolerance: string;
            /**
             * From Day
             * Format: date
             */
            from_day: string;
            /** Logged Days */
            logged_days: number;
            /**
             * To Day
             * Format: date
             */
            to_day: string;
        };
        /** RecipeItemRequest */
        RecipeItemRequest: {
            /** Food Catalog Item Id */
            food_catalog_item_id?: string | null;
            /** Grams */
            grams: number | string;
            /** Quantity */
            quantity: number | string;
            /** Unit */
            unit: string;
            /** User Food Id */
            user_food_id?: string | null;
        };
        /** RenameSavedMealRequest */
        RenameSavedMealRequest: {
            /** Name */
            name: string;
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** ReusableMealItem */
        ReusableMealItem: {
            /** Brand */
            brand?: string | null;
            /** Calories Per 100G */
            calories_per_100g?: string | null;
            /** Carbohydrates Per 100G */
            carbohydrates_per_100g?: string | null;
            /** Catalogue Type */
            catalogue_type?: ("generic" | "product" | "custom") | null;
            /** Fat Per 100G */
            fat_per_100g?: string | null;
            /** Fiber Per 100G */
            fiber_per_100g?: string | null;
            /** Food Catalog Item Id */
            food_catalog_item_id?: string | null;
            /** Food Name */
            food_name: string;
            /** Grams */
            grams: string;
            /** Image Url */
            image_url?: string | null;
            /** Portions */
            portions?: components["schemas"]["FoodPortionCandidate"][];
            /** Protein Per 100G */
            protein_per_100g?: string | null;
            /** Quantity */
            quantity: string;
            /** Sugars Per 100G */
            sugars_per_100g?: string | null;
            /**
             * Unavailable
             * @default false
             */
            unavailable: boolean;
            /** Unit */
            unit: string;
            /** User Food Id */
            user_food_id?: string | null;
        };
        /** ReusableMealListResponse */
        ReusableMealListResponse: {
            /** Meals */
            meals: components["schemas"]["ReusableMealResponse"][];
        };
        /** ReusableMealResponse */
        ReusableMealResponse: {
            /** Calories */
            calories?: string | null;
            /** Created At */
            created_at?: string | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Item Count */
            item_count: number;
            /** Items */
            items: components["schemas"]["ReusableMealItem"][];
            /**
             * Kind
             * @enum {string}
             */
            kind: "favorite" | "recent" | "frequent";
            /** Last Used At */
            last_used_at?: string | null;
            /**
             * Meal Type
             * @enum {string}
             */
            meal_type: "breakfast" | "lunch" | "snack" | "dinner";
            /** Name */
            name: string;
            /**
             * Needs Review
             * @default false
             */
            needs_review: boolean;
            /**
             * Occurrence Count
             * @default 1
             */
            occurrence_count: number;
            /** Preferred Time */
            preferred_time?: string | null;
            /** Source Logged At */
            source_logged_at?: string | null;
            /** Updated At */
            updated_at?: string | null;
            /**
             * Use Count
             * @default 0
             */
            use_count: number;
        };
        /** SavedMealRequest */
        SavedMealRequest: {
            /** Items */
            items: components["schemas"]["RecipeItemRequest"][];
            /**
             * Meal Type
             * @enum {string}
             */
            meal_type: "breakfast" | "lunch" | "snack" | "dinner";
            /** Name */
            name: string;
            /**
             * Preferred Time
             * Format: time
             */
            preferred_time: string;
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** SaveMealFromLogRequest */
        SaveMealFromLogRequest: {
            /**
             * Meal Id
             * Format: uuid
             */
            meal_id: string;
            /** Name */
            name: string;
            /**
             * Preferred Time
             * Format: time
             */
            preferred_time: string;
            /**
             * Replace Existing
             * @default false
             */
            replace_existing: boolean;
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** StreakResponse */
        StreakResponse: {
            /** Days */
            days: number;
            /** Through Day */
            through_day?: string | null;
        };
        /** UpdateMealRequest */
        UpdateMealRequest: {
            /** Items */
            items: components["schemas"]["MealItemRequest"][];
            /**
             * Logged At
             * Format: date-time
             */
            logged_at: string;
            /**
             * Meal Type
             * @enum {string}
             */
            meal_type: "breakfast" | "lunch" | "snack" | "dinner";
        };
        /** UserResponse */
        UserResponse: {
            /**
             * Created At
             * Format: date-time
             */
            created_at: string;
            /** Display Name */
            display_name: string;
            /** Email */
            email: string;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Onboarding Complete */
            onboarding_complete: boolean;
        };
        /** ValidationError */
        ValidationError: {
            /** Location */
            loc: (string | number)[];
            /** Message */
            msg: string;
            /** Error Type */
            type: string;
        };
        /** WeeklyRequest */
        WeeklyRequest: {
            /**
             * Effective From
             * Format: date
             */
            effective_from: string;
            /** Maintenance Calories */
            maintenance_calories: number | string;
        };
        /** WeeklyState */
        WeeklyState: {
            /**
             * Effective From
             * Format: date
             */
            effective_from: string;
            /** Maintenance Calories */
            maintenance_calories: string;
            /** Previous Calories */
            previous_calories?: string | null;
        };
        /** WeightGoalRequest */
        WeightGoalRequest: {
            /**
             * Effective From
             * Format: date
             */
            effective_from: string;
            /** Target Weight Kg */
            target_weight_kg: number | string;
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** WeightGoalResponse */
        WeightGoalResponse: {
            /**
             * Effective From
             * Format: date
             */
            effective_from: string;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Target Weight Kg */
            target_weight_kg: string;
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
        };
        /** WeightRequest */
        WeightRequest: {
            /** Amr Kcal */
            amr_kcal?: number | null;
            /** Bmr Kcal */
            bmr_kcal?: number | null;
            /** Body Fat Pct */
            body_fat_pct?: number | string | null;
            /** Body Water Pct */
            body_water_pct?: number | string | null;
            /** Bone Kg */
            bone_kg?: number | string | null;
            /**
             * Measured On
             * Format: date
             */
            measured_on: string;
            /** Muscle Pct */
            muscle_pct?: number | string | null;
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
            /** Weight Kg */
            weight_kg: number | string;
        };
        /** WeightResponse */
        WeightResponse: {
            /** Amr Kcal */
            amr_kcal?: number | null;
            /** Bmr Kcal */
            bmr_kcal?: number | null;
            /** Body Fat Pct */
            body_fat_pct?: string | null;
            /** Body Water Pct */
            body_water_pct?: string | null;
            /** Bone Kg */
            bone_kg?: string | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Measured On
             * Format: date
             */
            measured_on: string;
            /** Muscle Pct */
            muscle_pct?: string | null;
            /** Source */
            source?: "health" | null;
            /**
             * User Id
             * Format: uuid
             */
            user_id: string;
            /** Weight Kg */
            weight_kg: string;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    create_alias_foods_aliases_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FoodAliasRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": null;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    barcode_lookup_foods_barcodes__barcode__get: {
        parameters: {
            query?: {
                user_id?: string | null;
            };
            header?: never;
            path: {
                barcode: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FoodResolutionResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_custom_foods_custom_get: {
        parameters: {
            query: {
                user_id: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FoodCandidate"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_custom_foods_custom_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CustomFoodRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FoodCandidate"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    update_custom_foods_custom__food_id__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                food_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CustomFoodRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FoodCandidate"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    resolve_foods_resolve_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FoodResolutionRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FoodResolutionResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    search_foods_search_get: {
        parameters: {
            query: {
                cursor?: number;
                limit?: number;
                query: string;
                user_id?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FoodSearchResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    save_goals_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GoalRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GoalResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    current_goals_current_get: {
        parameters: {
            query: {
                day: string;
                user_id: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GoalResponse"] | null;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    health_health_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HealthResponse"];
                };
            };
        };
    };
    list_for_day_meals_get: {
        parameters: {
            query: {
                day: string;
                timezone_offset_minutes?: number;
                user_id: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DayMealsResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_meals_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateMealRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MealDetailResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_one_meals__meal_id__get: {
        parameters: {
            query: {
                user_id: string;
            };
            header?: never;
            path: {
                meal_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MealDetailResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    update_meals__meal_id__put: {
        parameters: {
            query: {
                user_id: string;
            };
            header?: never;
            path: {
                meal_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateMealRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MealDetailResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_meals__meal_id__delete: {
        parameters: {
            query: {
                user_id: string;
            };
            header?: never;
            path: {
                meal_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    state_onboarding_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OnboardingState"];
                };
            };
        };
    };
    calculate_onboarding_calculate_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CalculationRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CalculatedPlan"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    complete_onboarding_complete_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CompleteOnboarding"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UserResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    correction_onboarding_correction_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CorrectionRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OnboardingState"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    draft_onboarding_draft_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OnboardingDraft-Input"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OnboardingState"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    weekly_onboarding_weekly_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WeeklyRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OnboardingState"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    calories_progress_calories_get: {
        parameters: {
            query: {
                days?: number;
                end_day?: string | null;
                /** @description Zona IANA de la persona (Europe/Madrid) para agrupar por su día local */
                timezone?: string | null;
                user_id: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProgressDay"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    streak_progress_streak_get: {
        parameters: {
            query: {
                end_day?: string | null;
                /** @description Zona IANA de la persona (Europe/Madrid) para agrupar por su día local */
                timezone?: string | null;
                user_id: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StreakResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    summary_progress_summary_get: {
        parameters: {
            query: {
                days?: number;
                end_day?: string | null;
                /** @description Zona IANA de la persona (Europe/Madrid) para agrupar por su día local */
                timezone?: string | null;
                user_id: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProgressSummary"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    ready_ready_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HealthResponse"];
                };
            };
        };
    };
    list_for_user_recipes_get: {
        parameters: {
            query: {
                meal_type?: ("breakfast" | "lunch" | "snack" | "dinner") | null;
                query?: string | null;
                user_id: string;
                view?: "favorites" | "recent" | "frequent";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReusableMealListResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_recipes_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SavedMealRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReusableMealResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_one_recipes__recipe_id__get: {
        parameters: {
            query: {
                user_id: string;
            };
            header?: never;
            path: {
                recipe_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReusableMealResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    update_recipes__recipe_id__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                recipe_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SavedMealRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReusableMealResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    remove_recipes__recipe_id__delete: {
        parameters: {
            query: {
                user_id: string;
            };
            header?: never;
            path: {
                recipe_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    rename_recipes__recipe_id__name_patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                recipe_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RenameSavedMealRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReusableMealResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    use_recipes__recipe_id__use_post: {
        parameters: {
            query: {
                user_id: string;
            };
            header?: never;
            path: {
                recipe_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReusableMealResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_from_log_recipes_from_meal_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SaveMealFromLogRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReusableMealResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    me_users_me_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UserResponse"];
                };
            };
        };
    };
    rename_users_me_patch: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DisplayNameRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UserResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_for_user_weight_get: {
        parameters: {
            query: {
                user_id: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WeightResponse"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    save_weight_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WeightRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WeightResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    current_goal_weight_goal_get: {
        parameters: {
            query: {
                day: string;
                user_id: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WeightGoalResponse"] | null;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    save_goal_weight_goal_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WeightGoalRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WeightGoalResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
}
