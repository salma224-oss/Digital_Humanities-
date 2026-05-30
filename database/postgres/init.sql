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
    
    -- Platform preference
    preferred_mode VARCHAR(20) DEFAULT 'explorer' CHECK (preferred_mode IN ('explorer', 'classroom')),
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_login_at TIMESTAMP WITH TIME ZONE,
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    email_verified BOOLEAN DEFAULT false,
    
    -- Email verification
    verification_code VARCHAR(6),
    verification_code_expires TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_preferred_mode ON users(preferred_mode);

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

-- ===========================================
-- VUES (Views) - Phase 1 Week 3
-- ===========================================

-- Vue: Statistiques des sessions
CREATE OR REPLACE VIEW v_session_stats AS
SELECT 
    s.id,
    s.name,
    s.status,
    s.created_at,
    u.username AS professor,
    COUNT(DISTINCT sp.user_id) AS participant_count,
    COUNT(DISTINCT pj.id) AS job_count,
    COUNT(DISTINCT CASE WHEN pj.status = 'completed' THEN pj.id END) AS completed_jobs
FROM sessions s
LEFT JOIN users u ON s.professor_id = u.id
LEFT JOIN session_participants sp ON s.id = sp.session_id
LEFT JOIN processing_jobs pj ON s.id = pj.session_id
GROUP BY s.id, s.name, s.status, s.created_at, u.username;

-- Vue: Statistiques des jobs de traitement
CREATE OR REPLACE VIEW v_job_stats AS
SELECT 
    pj.id,
    pj.status,
    pj.progress,
    pj.created_at,
    pj.started_at,
    pj.completed_at,
    CASE 
        WHEN pj.completed_at IS NOT NULL AND pj.started_at IS NOT NULL 
        THEN EXTRACT(EPOCH FROM (pj.completed_at - pj.started_at))
        ELSE NULL 
    END AS processing_duration_seconds,
    s.name AS session_name,
    u.username AS user_name
FROM processing_jobs pj
LEFT JOIN sessions s ON pj.session_id = s.id
LEFT JOIN users u ON pj.user_id = u.id;

-- Vue: Cache geocoding stats
CREATE OR REPLACE VIEW v_geocache_stats AS
SELECT 
    entity_type,
    COUNT(*) AS total_entries,
    COUNT(CASE WHEN latitude IS NOT NULL THEN 1 END) AS geocoded_count,
    AVG(confidence) AS avg_confidence,
    MAX(accessed_at) AS last_accessed
FROM entities_cache
GROUP BY entity_type;

-- ===========================================
-- FONCTIONS UTILITAIRES - Phase 1 Week 3
-- ===========================================

-- Fonction: Generer un token de partage
CREATE OR REPLACE FUNCTION generate_share_token()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.share_token IS NULL THEN
        NEW.share_token := encode(gen_random_bytes(16), 'hex');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_generate_share_token
    BEFORE INSERT OR UPDATE ON visualizations
    FOR EACH ROW
    EXECUTE FUNCTION generate_share_token();

-- Fonction: Nettoyer les sessions expirees
CREATE OR REPLACE FUNCTION cleanup_expired_sessions()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM sessions 
    WHERE expires_at IS NOT NULL 
      AND expires_at < CURRENT_TIMESTAMP;
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Fonction: Mettre a jour le cache geocoding
CREATE OR REPLACE FUNCTION update_geocache_access()
RETURNS VOID AS $$
BEGIN
    UPDATE entities_cache
    SET accessed_at = CURRENT_TIMESTAMP,
        access_count = access_count + 1
    WHERE normalized_name = $1 AND entity_type = $2;
END;
$$ LANGUAGE plpgsql;

-- Fonction: Statistiques globales
CREATE OR REPLACE FUNCTION get_global_stats()
RETURNS TABLE(
    total_users BIGINT,
    total_sessions BIGINT,
    total_jobs BIGINT,
    completed_jobs BIGINT,
    total_annotations BIGINT,
    total_visualizations BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        (SELECT COUNT(*) FROM users)::BIGINT,
        (SELECT COUNT(*) FROM sessions)::BIGINT,
        (SELECT COUNT(*) FROM processing_jobs)::BIGINT,
        (SELECT COUNT(*) FROM processing_jobs WHERE status = 'completed')::BIGINT,
        (SELECT COUNT(*) FROM annotations)::BIGINT,
        (SELECT COUNT(*) FROM visualizations)::BIGINT;
END;
$$ LANGUAGE plpgsql;

-- ===========================================
-- DONNEES DE TEST - Phase 1 Week 3
-- ===========================================

-- Utilisateur de test: Professeur
INSERT INTO users (id, email, username, password_hash, role, full_name, preferred_mode, is_active, email_verified)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'professor@example.com',
    'professor_demo',
    '$2a$12$Wft6d8iXm.7FM7wokRBqROF9TqGgmyUpWtHv7wV00IynkLXet/cRy', -- password: demo123
    'professor',
    'Professeur Demo',
    'classroom',
    true,
    true
) ON CONFLICT (id) DO NOTHING;

-- Utilisateur de test: Étudiant
INSERT INTO users (id, email, username, password_hash, role, full_name, preferred_mode, is_active, email_verified)
VALUES (
    '00000000-0000-0000-0000-000000000010',
    'student@example.com',
    'student_demo',
    '$2a$12$Wft6d8iXm.7FM7wokRBqROF9TqGgmyUpWtHv7wV00IynkLXet/cRy', -- password: demo123
    'student',
    'Étudiant Demo',
    'classroom',
    true,
    true
) ON CONFLICT (id) DO NOTHING;

-- Utilisateur de test: Explorateur libre
INSERT INTO users (id, email, username, password_hash, role, full_name, preferred_mode, is_active, email_verified)
VALUES (
    '00000000-0000-0000-0000-000000000011',
    'explorer@example.com',
    'explorer_demo',
    '$2a$12$Wft6d8iXm.7FM7wokRBqROF9TqGgmyUpWtHv7wV00IynkLXet/cRy', -- password: demo123
    'explorer',
    'Explorateur Demo',
    'explorer',
    true,
    true
) ON CONFLICT (id) DO NOTHING;

-- Session de test
INSERT INTO sessions (id, name, description, professor_id, status, is_public)
VALUES (
    '00000000-0000-0000-0000-000000000002',
    'Demo: Peste Noire',
    'Session de demonstration avec le texte de la Peste Noire',
    '00000000-0000-0000-0000-000000000001',
    'active',
    true
);

-- Job de test
INSERT INTO processing_jobs (id, session_id, user_id, input_text, input_source, status, progress, result)
VALUES (
    '00000000-0000-0000-0000-000000000003',
    '00000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000001',
    'La Peste Noire frappa l''Europe en 1347.',
    'text',
    'completed',
    100,
    '{"entities": 9, "relations": 5}'
);

-- Entites cache de test
INSERT INTO entities_cache (id, entity_name, entity_type, normalized_name, latitude, longitude, country_code, confidence)
VALUES 
    ('00000000-0000-0000-0000-000000000004', 'Paris', 'LOC', 'paris', 48.8566, 2.3522, 'FR', 0.98),
    ('00000000-0000-0000-0000-000000000005', 'France', 'LOC', 'france', 46.2276, 2.2137, 'FR', 0.95),
    ('00000000-0000-0000-0000-000000000006', 'Europe', 'LOC', 'europe', 54.5260, 15.2551, NULL, 0.90),
    ('00000000-0000-0000-0000-000000000007', 'Sicile', 'LOC', 'sicile', 37.5999, 14.0154, 'IT', 0.85);

