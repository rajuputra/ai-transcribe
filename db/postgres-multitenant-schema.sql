-- Multi-Tenant PostgreSQL Schema Reference (Row-Level Security Enabled)
-- Compatible with PostgreSQL 15+ and Drizzle/Next.js deployments

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(80) NOT NULL UNIQUE,
  plan VARCHAR(20) NOT NULL DEFAULT 'team' CHECK (plan IN ('starter', 'team', 'enterprise')),
  owner_id UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE tenant_members (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id)
);

CREATE TABLE meetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id),
  title VARCHAR(160) NOT NULL,
  source VARCHAR(24) NOT NULL CHECK (source IN ('microphone', 'meeting_audio', 'upload', 'demo')),
  language VARCHAR(20) NOT NULL DEFAULT 'id-ID',
  status VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('draft', 'completed', 'archived')),
  duration_sec INTEGER NOT NULL DEFAULT 0,
  word_count INTEGER NOT NULL DEFAULT 0,
  transcript_text TEXT NOT NULL,
  segments JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary JSONB,
  tags TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_meetings_tenant_created ON meetings (tenant_id, created_at DESC);

-- Enable Strict Row-Level Security (RLS) for Multi-Tenant Isolation
ALTER TABLE meetings ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_select ON meetings
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM tenant_members tm
      WHERE tm.tenant_id = meetings.tenant_id
        AND tm.user_id = current_setting('app.current_user_id', true)::uuid
    )
  );

CREATE POLICY tenant_isolation_insert ON meetings
  FOR INSERT
  WITH CHECK (
    author_id = current_setting('app.current_user_id', true)::uuid
    AND EXISTS (
      SELECT 1 FROM tenant_members tm
      WHERE tm.tenant_id = meetings.tenant_id
        AND tm.user_id = current_setting('app.current_user_id', true)::uuid
    )
  );
