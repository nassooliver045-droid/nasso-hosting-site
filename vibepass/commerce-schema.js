'use strict';
// Migração idempotente do esquema comercial. Executada por inventory.js dentro da
// transação de setup, sob pg_advisory_xact_lock, com um client já em BEGIN.

const PAYMENT_STATUSES = [
  'pending', 'approved', 'rejected', 'refunded',
  'cancelled', 'expired', 'charged_back',
  'late_review', // pago após a reserva expirar e sem estoque: exige ação do administrador
  'review'       // divergência (valor, status inesperado): exige ação do administrador
];

module.exports = async function migrateCommerce(c) {
  await c.query(`
    ALTER TABLE vp_orders
      ADD COLUMN IF NOT EXISTS request_id text,
      ADD COLUMN IF NOT EXISTS commerce_mode text CHECK(commerce_mode IN ('sandbox','live')),
      ADD COLUMN IF NOT EXISTS terms_version text,
      ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz,
      ADD COLUMN IF NOT EXISTS provider_status text,
      ADD COLUMN IF NOT EXISTS refunded_at timestamptz,
      ADD COLUMN IF NOT EXISTS refund_reason text,
      ADD COLUMN IF NOT EXISTS dispute_status text CHECK(dispute_status IN ('open','won','lost')),
      ADD COLUMN IF NOT EXISTS dispute_note text,
      ADD COLUMN IF NOT EXISTS ticket_invalidation_required boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS late_payment boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
    CREATE UNIQUE INDEX IF NOT EXISTS vp_orders_request ON vp_orders(buyer_uid, request_id) WHERE request_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS vp_orders_pending ON vp_orders(payment_status, created_at) WHERE payment_status = 'pending';
  `);

  // Amplia o CHECK de payment_status apenas se ainda não contém os novos valores.
  const list = PAYMENT_STATUSES.map(s => `'${s}'`).join(',');
  const { rows } = await c.query(`
    SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
    WHERE conrelid = 'vp_orders'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%payment_status%' AND pg_get_constraintdef(oid) LIKE '%''pending''%'`);
  if (!rows.length) {
    await c.query(`ALTER TABLE vp_orders ADD CONSTRAINT vp_orders_payment_status_check CHECK(payment_status IN (${list}))`);
  } else if (!rows[0].def.includes('late_review')) {
    await c.query(`ALTER TABLE vp_orders DROP CONSTRAINT "${rows[0].conname.replace(/"/g, '')}"`);
    await c.query(`ALTER TABLE vp_orders ADD CONSTRAINT vp_orders_payment_status_check CHECK(payment_status IN (${list}))`);
  }

  await c.query(`
    CREATE TABLE IF NOT EXISTS vp_payment_events(
      id bigserial PRIMARY KEY,
      event_key text UNIQUE NOT NULL,
      provider_id text NOT NULL,
      source text NOT NULL,
      provider_status text,
      outcome text,
      received_at timestamptz NOT NULL DEFAULT now(),
      processed_at timestamptz);
    CREATE TABLE IF NOT EXISTS vp_refunds(
      id bigserial PRIMARY KEY,
      order_id uuid NOT NULL REFERENCES vp_orders(id),
      requested_by text NOT NULL,
      reason text NOT NULL,
      amount_cents integer NOT NULL CHECK(amount_cents>0),
      idempotency_key text UNIQUE NOT NULL,
      provider_status text,
      created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS vp_order_ticket_history(
      id bigserial PRIMARY KEY,
      order_id uuid NOT NULL REFERENCES vp_orders(id),
      ticket_id uuid NOT NULL REFERENCES vp_ticket_register(id),
      outcome text NOT NULL CHECK(outcome IN ('returned_to_stock','voided')),
      reason text NOT NULL,
      released_at timestamptz NOT NULL DEFAULT now());
    ALTER TABLE vp_pdf_reviews ADD COLUMN IF NOT EXISTS transferable boolean;
    ALTER TABLE vp_inventory ADD COLUMN IF NOT EXISTS sales_enabled_by text, ADD COLUMN IF NOT EXISTS sales_enabled_at timestamptz;
  `);
};

module.exports.PAYMENT_STATUSES = PAYMENT_STATUSES;
