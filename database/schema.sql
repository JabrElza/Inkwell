-- Tables the app needs before it can start.
-- The rest (reading progress, reports, audio, stats...) is created by the
-- backend the first time that feature gets used.

CREATE TABLE IF NOT EXISTS users (
    uuid CHAR(36) NOT NULL PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    username VARCHAR(255) NOT NULL,
    password VARCHAR(255) NOT NULL,
    firstName VARCHAR(255) NULL,
    lastName VARCHAR(255) NULL,
    language VARCHAR(10) NOT NULL DEFAULT 'en-US',
    UNIQUE KEY users_email_unique (email),
    UNIQUE KEY users_username_unique (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS profiles (
    uuid CHAR(36) NOT NULL PRIMARY KEY,
    description TEXT NULL,
    isHidden TINYINT(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Only the hash of a session token is stored, never the token itself.
CREATE TABLE IF NOT EXISTS sessions (
    token_hash CHAR(64) NOT NULL PRIMARY KEY,
    uuid CHAR(36) NOT NULL,
    expires_at DATETIME NOT NULL,
    INDEX sessions_uuid_idx (uuid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS passwordResets (
    resetId INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    uuid CHAR(36) NOT NULL,
    resetToken CHAR(64) NOT NULL,
    used TINYINT(1) NOT NULL DEFAULT 0,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expiresAt DATETIME NOT NULL,
    INDEX password_resets_token_idx (resetToken)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS stories (
    storyId INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    createdBy CHAR(36) NOT NULL,
    storyTitle VARCHAR(255) NOT NULL,
    description TEXT NULL,
    genre VARCHAR(64) NULL,
    coverUrl VARCHAR(512) NULL,
    status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
    INDEX stories_created_by_idx (createdBy)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- A published chapter and its unpublished edits share one chapterId,
-- so the key has to include the status.
CREATE TABLE IF NOT EXISTS chapters (
    chapterId INT NOT NULL AUTO_INCREMENT,
    storyId INT NOT NULL,
    chapterNum INT NOT NULL,
    chapterTitle VARCHAR(255) NULL,
    chapterBody MEDIUMTEXT NOT NULL,
    status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
    PRIMARY KEY (chapterId, status),
    INDEX chapters_story_idx (storyId, chapterNum)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS storyGenres (
    storyId INT NOT NULL,
    genre VARCHAR(64) NOT NULL,
    PRIMARY KEY (storyId, genre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS storyCollaborators (
    storyId INT NOT NULL,
    userUuid CHAR(36) NOT NULL,
    PRIMARY KEY (storyId, userUuid),
    INDEX story_collaborators_user_idx (userUuid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS storyRatings (
    storyId INT NOT NULL,
    userId CHAR(36) NOT NULL,
    rating TINYINT UNSIGNED NOT NULL,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (storyId, userId)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS follows (
    uuid CHAR(36) NOT NULL PRIMARY KEY,
    followerOf JSON NOT NULL,
    followedBy JSON NOT NULL,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS messages (
    messageId INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    senderUuid CHAR(36) NOT NULL,
    recipientUuid CHAR(36) NOT NULL,
    messageText TEXT NOT NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    readByRecipient BOOLEAN NOT NULL DEFAULT FALSE,
    INDEX messages_sender_idx (senderUuid),
    INDEX messages_recipient_idx (recipientUuid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS groupConversations (
    conversationId INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS groupConversationMembers (
    conversationId INT UNSIGNED NOT NULL,
    userUuid CHAR(36) NOT NULL,
    PRIMARY KEY (conversationId, userUuid),
    INDEX group_members_user_idx (userUuid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS groupMessages (
    messageId INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    conversationId INT UNSIGNED NOT NULL,
    senderUuid CHAR(36) NOT NULL,
    messageText TEXT NOT NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX group_messages_conversation_idx (conversationId)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS comments (
    commentId INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    storyId INT NOT NULL,
    userUuid CHAR(36) NOT NULL,
    commentText TEXT NOT NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX comments_story_id_idx (storyId)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS annotations (
    annotationId INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    chapterId INT NOT NULL,
    userUuid CHAR(36) NOT NULL,
    startPosition INT NOT NULL,
    endPosition INT NOT NULL,
    annotationText TEXT NOT NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX annotations_chapter_id_idx (chapterId)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS bookmarks (
    userUuid CHAR(36) NOT NULL,
    storyId INT NOT NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (userUuid, storyId),
    INDEX bookmarks_story_idx (storyId)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Not used by any page, but deleting a story clears rows from it.
CREATE TABLE IF NOT EXISTS chapterRatings (
    chapterId INT NOT NULL,
    userId CHAR(36) NOT NULL,
    rating TINYINT UNSIGNED NOT NULL,
    PRIMARY KEY (chapterId, userId)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
