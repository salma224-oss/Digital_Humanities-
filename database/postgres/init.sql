-- ===========================================
-- THE TEMPORAL ATLAS
-- PostgreSQL Schema - Phase 1
-- ===========================================

-- Extension UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ===========================================
-- TABLE: users
-- ===========================================
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    username VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'explorer' CHECK (role IN ('explorer', 'student', 'professor', 'admin')),
    
    -- Profile
    full_name VARCHAR(200),
    institution VARCHAR(200),
    avatar_url TEXT,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_login_at TIMESTAMP WITH TIME ZONE,
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    email_verified BOOLEAN DEFAULT false
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);

-- ===========================================
-- TABLE: sessions (Classroom)
-- ===========================================
CREATE TABLE IF NOT EXISTS sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(200) NOT NULL,
    description TEXT,
    
    -- Ownership
    professor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    
    -- Configuration
    settings JSONB DEFAULT '{}',
    is_public BOOLEAN DEFAULT false,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP WITH TIME ZONE,
    
    -- Status
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed', 'archived'))
);

CREATE INDEX idx_sessions_professor ON sessions(professor_id);
CREATE INDEX idx_sessions_status ON sessions(status);

-- ===========================================
-- TABLE: session_participants
-- ===========================================
CREATE TABLE IF NOT EXISTS session_participants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) DEFAULT 'student' CHECK (role IN ('student', 'observer')),
    
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    left_at TIMESTAMP WITH TIME ZONE,
    
    UNIQUE(session_id, user_id)
);

CREATE INDEX idx_participants_session ON session_participants(session_id);
CREATE INDEX idx_participants_user ON session_participants(user_id);

-- ===========================================
-- TABLE: processing_jobs
-- ===========================================
CREATE TABLE IF NOT EXISTS processing_jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
    
    -- Input
    input_text TEXT,
    input_source VARCHAR(50), -- 'text', 'pdf', 'url'
    input_url TEXT,
    
    -- Configuration
    language VARCHAR(10) DEFAULT 'auto',
    config JSONB DEFAULT '{}',
    
    -- Status
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN (
        'pending', 'processing', 'completed', 'failed', 'cancelled'
    )),
    
    -- Progress
    progress INTEGER DEFAULT 0, -- 0-100
    current_step VARCHAR(50),
    
    -- Output
    result JSONB,
    error_message TEXT,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    
    -- User
    user_id UUID REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_jobs_session ON processing_jobs(session_id);
CREATE INDEX idx_jobs_status ON processing_jobs(status);
CREATE INDEX idx_jobs_user ON processing_jobs(user_id);
CREATE INDEX idx_jobs_created ON processing_jobs(created_at DESC);

-- ===========================================
-- TABLE: entities_cache (Géocodage)
-- ===========================================
CREATE TABLE IF NOT EXISTS entities_cache (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    entity_name VARCHAR(500) NOT NULL,
    entity_type VARCHAR(50),
    normalized_name VARCHAR(500),
    
    -- Geocoding result
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    country_code VARCHAR(3),
    city VARCHAR(200),
    
    -- Confidence
    confidence DECIMAL(3, 2) DEFAULT 0.5,
    
    -- Source
    source VARCHAR(50) DEFAULT 'nominatim',
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    accessed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    access_count INTEGER DEFAULT 0
);

CREATE UNIQUE INDEX idx_cache_entity ON entities_cache(normalized_name, entity_type);
CREATE INDEX idx_cache_coordinates ON entities_cache(latitude, longitude);
CREATE INDEX idx_cache_accessed ON entities_cache(accessed_at);

-- ===========================================
-- TABLE: annotations (Classroom)
-- ===========================================
CREATE TABLE IF NOT EXISTS annotations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    
    -- Type
    type VARCHAR(30) CHECK (type IN (
        'marker', 'highlight', 'comment', 'link', 'freehand'
    )),
    
    -- Data
    data JSONB NOT NULL,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_annotations_session ON annotations(session_id);
CREATE INDEX idx_annotations_user ON annotations(user_id);
CREATE INDEX idx_annotations_type ON annotations(type);

-- ===========================================
-- TABLE: visualizations (Exports)
-- ===========================================
CREATE TABLE IF NOT EXISTS visualizations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    
    -- Content
    name VARCHAR(200) NOT NULL,
    description TEXT,
    data JSONB NOT NULL,
    
    -- Export format
    export_format VARCHAR(20),
    export_url TEXT,
    
    -- Sharing
    is_public BOOLEAN DEFAULT false,
    share_token VARCHAR(100) UNIQUE,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_vis_session ON visualizations(session_id);
CREATE INDEX idx_vis_user ON visualizations(user_id);
CREATE INDEX idx_vis_public ON visualizations(is_public);
CREATE INDEX idx_vis_share_token ON visualizations(share_token);

-- ===========================================
-- TABLE: whatif_simulations
-- ===========================================
CREATE TABLE IF NOT EXISTS whatif_simulations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    
    -- Original data
    original_graph_id UUID,
    
    -- Simulation
    hypothesis TEXT NOT NULL,
    parameters JSONB DEFAULT '{}',
    result JSONB,
    
    -- Status
    status VARCHAR(20) DEFAULT 'pending',
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_whatif_session ON whatif_simulations(session_id);
CREATE INDEX idx_whatif_user ON whatif_simulations(user_id);

-- ===========================================
-- TRIGGER: updated_at
-- ===========================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_sessions_updated_at BEFORE UPDATE ON sessions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_annotations_updated_at BEFORE UPDATE ON annotations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_visualizations_updated_at BEFORE UPDATE ON visualizations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ===========================================
-- ACCESS CONTROL
-- ===========================================
-- Revoke all by default
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;

-- Grant basic read access for authenticated users (Phase 4+)
-- GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
