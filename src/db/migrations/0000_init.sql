CREATE TYPE data_source_enum AS ENUM ('sample_demo', 'pilot_test');
CREATE TYPE shift_type_enum AS ENUM ('morning', 'lunch', 'evening', 'full_day');
CREATE TYPE bundle_mode_enum AS ENUM ('discount_70', 'donation');
CREATE TYPE bundle_status_enum AS ENUM ('available', 'claimed', 'expired');

CREATE TABLE menu_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    data_source data_source_enum NOT NULL DEFAULT 'pilot_test',
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    default_unit_weight_kg NUMERIC(6, 3) NOT NULL CHECK (default_unit_weight_kg > 0),
    unit_cost_usd NUMERIC(8, 2) NOT NULL CHECK (unit_cost_usd >= 0),
    unit_price_usd NUMERIC(8, 2) NOT NULL CHECK (unit_price_usd >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_menu_items_source ON menu_items (data_source, created_at DESC);

CREATE TABLE shift_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    data_source data_source_enum NOT NULL DEFAULT 'pilot_test',
    menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    shift_date DATE NOT NULL,
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    shift_type shift_type_enum NOT NULL,
    prepped_qty INTEGER NOT NULL CHECK (prepped_qty > 0),
    sold_qty INTEGER NOT NULL CHECK (sold_qty >= 0 AND sold_qty <= prepped_qty),
    surplus_qty INTEGER GENERATED ALWAYS AS (prepped_qty - sold_qty) STORED,
    recommended_qty_at_start INTEGER CHECK (recommended_qty_at_start IS NULL OR recommended_qty_at_start >= 0),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_shift_logs_forecast
    ON shift_logs (data_source, menu_item_id, day_of_week, shift_date DESC);

CREATE TABLE rescue_bundles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    data_source data_source_enum NOT NULL DEFAULT 'pilot_test',
    bundle_code VARCHAR(16) NOT NULL UNIQUE,
    menu_item_id UUID REFERENCES menu_items(id) ON DELETE SET NULL,
    ai_predicted_category TEXT,
    ai_confidence_score NUMERIC(4, 3) CHECK (
        ai_confidence_score IS NULL OR (ai_confidence_score >= 0 AND ai_confidence_score <= 1)
    ),
    used_manual_fallback BOOLEAN NOT NULL DEFAULT FALSE,
    was_overridden BOOLEAN NOT NULL DEFAULT FALSE,
    confirmed_category TEXT NOT NULL,
    estimated_weight_kg NUMERIC(6, 3) NOT NULL CHECK (estimated_weight_kg > 0),
    co2_prevented_kg NUMERIC(8, 3) NOT NULL CHECK (co2_prevented_kg >= 0),
    original_value_usd NUMERIC(8, 2) NOT NULL CHECK (original_value_usd >= 0),
    rescue_price_usd NUMERIC(8, 2) NOT NULL CHECK (rescue_price_usd >= 0),
    bundle_mode bundle_mode_enum NOT NULL,
    status bundle_status_enum NOT NULL DEFAULT 'available',
    claimed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_rescue_bundles_source ON rescue_bundles (data_source, created_at DESC);
