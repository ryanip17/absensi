-- Face Recognition Attendance System - Database Schema
-- Run this file to initialize the database

CREATE DATABASE IF NOT EXISTS attendance_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE attendance_db;

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(100)        NOT NULL,
  email      VARCHAR(150)        NOT NULL UNIQUE,
  password   VARCHAR(255)        NOT NULL,
  role       ENUM('admin','user') NOT NULL DEFAULT 'user',
  created_at TIMESTAMP           NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP           NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_email (email)
) ENGINE=InnoDB;

-- Face descriptors table (128-dimensional Float32Array stored as JSON)
CREATE TABLE IF NOT EXISTS face_descriptors (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT          NOT NULL,
  descriptor JSON         NOT NULL,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_user_face (user_id)
) ENGINE=InnoDB;

-- Attendance logs table
CREATE TABLE IF NOT EXISTS attendance_logs (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT                        NOT NULL,
  type       ENUM('check-in','check-out') NOT NULL,
  timestamp  TIMESTAMP                  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_date (user_id, timestamp)
) ENGINE=InnoDB;

-- Seed default admin account
-- Default password: "password"  <-- CHANGE THIS after first login!
-- bcrypt hash of 'password' with cost 10
INSERT IGNORE INTO users (name, email, password, role) VALUES (
  'Administrator',
  'admin@example.com',
  '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.',
  'admin'
);
