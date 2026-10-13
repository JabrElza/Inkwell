-- Sprint 2 test data reset for phpMyAdmin (SQL tab). Equivalent to Sprint2Init.php.
-- Only deletes/inserts rows for Sprint2Tester; no tables are created or dropped.
-- Login password for Sprint2Tester: ItSpr*ntTw0

-- Match the tables' collation so variables/literals compare cleanly (avoids error #1267).
SET NAMES utf8mb4 COLLATE utf8mb4_0900_ai_ci;

START TRANSACTION;

SET @email = 'Sprint2Tester@gmail.com';
SET @username = 'Sprint2Tester';

-- Remove any existing Sprint2Tester data.
DELETE FROM storyGenres WHERE storyId IN (
    SELECT storyId FROM stories WHERE createdBy IN (
        SELECT uuid FROM users WHERE email = @email OR username = @username));
DELETE FROM comments WHERE storyId IN (
    SELECT storyId FROM stories WHERE createdBy IN (
        SELECT uuid FROM users WHERE email = @email OR username = @username));
DELETE FROM comments WHERE userUuid IN (
    SELECT uuid FROM users WHERE email = @email OR username = @username);
DELETE FROM storyRatings WHERE storyId IN (
    SELECT storyId FROM stories WHERE createdBy IN (
        SELECT uuid FROM users WHERE email = @email OR username = @username));
DELETE FROM chapters WHERE storyId IN (
    SELECT storyId FROM stories WHERE createdBy IN (
        SELECT uuid FROM users WHERE email = @email OR username = @username));
DELETE FROM stories WHERE createdBy IN (
    SELECT uuid FROM users WHERE email = @email OR username = @username);
DELETE FROM sessions WHERE uuid IN (
    SELECT uuid FROM users WHERE email = @email OR username = @username);
DELETE FROM passwordResets WHERE uuid IN (
    SELECT uuid FROM users WHERE email = @email OR username = @username);
DELETE FROM profiles WHERE uuid IN (
    SELECT uuid FROM users WHERE email = @email OR username = @username);
DELETE FROM users WHERE email = @email OR username = @username;

-- User and profile.
SET @uuid = UUID();

INSERT INTO users (uuid, email, username, password, firstName, lastName)
VALUES (@uuid, @email, @username,
        '$2y$12$gz3p/h809kCbmqmhrp./SOe4zYDFDBs69nvqOHaOPJDHnYFxo9eZC',
        'Sprint 2', 'Tester');

INSERT INTO profiles (uuid, description)
VALUES (@uuid, 'I graduated from the author school of authoring. i''m good at this.');

-- Stories.
INSERT INTO stories (createdBy, storyTitle, genre, status) VALUES
    (@uuid, 'The Hollow Crown', NULL, 'published'),
    (@uuid, 'Meridian', NULL, 'published'),
    (@uuid, 'New story idea', NULL, 'draft'),
    (@uuid, 'Science Fiction Search Test Story', 'Science Fiction', 'published'),
    (@uuid, 'Fantasy Search Test Story', 'Fantasy', 'published'),
    (@uuid, 'Genre Change Acceptance Story', 'Fantasy', 'published'),
    (@uuid, 'Table of Contents Test Story', NULL, 'published'),
    (@uuid, 'Single Chapter Table of Contents Story', NULL, 'published'),
    (@uuid, 'Chapter Navigation Test Story', NULL, 'published'),
    (@uuid, 'Empty Chapter Test Story', NULL, 'published'),
    (@uuid, 'Repeated Chapter Test Story', NULL, 'published');

-- Story genres.
INSERT INTO storyGenres (storyId, genre)
SELECT storyId, genre FROM stories WHERE createdBy = @uuid AND genre IS NOT NULL;

-- Chapters (all published).
INSERT INTO chapters (storyId, chapterNum, chapterTitle, chapterBody, status)
SELECT s.storyId, c.chapterNum, c.chapterTitle, c.chapterBody, 'published'
FROM stories s
JOIN (
    SELECT 'The Hollow Crown' AS storyTitle, 1 AS chapterNum, 'The Coronation' AS chapterTitle,
           'The crown was cold against Elara''s hands. Beyond the palace windows, the city waited for a queen. To be continued.' AS chapterBody
    UNION ALL SELECT 'Meridian', 1, 'North Star',
           'At midnight, Mara found the old observatory still glowing above the harbor.'
    UNION ALL SELECT 'Science Fiction Search Test Story', 1, 'Signal Beyond Europa',
           'A signal echoed from Europa beneath the frozen ocean.'
    UNION ALL SELECT 'Genre Change Acceptance Story', 1, 'Genre Change Chapter',
           'This published chapter remains visible after the genre is changed.'
    UNION ALL SELECT 'Table of Contents Test Story', 1, 'The Arrival',
           'The ship entered orbit above Europa.'
    UNION ALL SELECT 'Table of Contents Test Story', 2, 'The Signal',
           'A signal repeated from beneath the ice.'
    UNION ALL SELECT 'Table of Contents Test Story', 3, 'The Descent',
           'The crew descended toward the hidden ocean.'
    UNION ALL SELECT 'Single Chapter Table of Contents Story', 1, 'The Only Chapter',
           'This story contains one published chapter.'
    UNION ALL SELECT 'Chapter Navigation Test Story', 1, 'First Existing Chapter',
           'This is the original content of the first existing chapter.'
    UNION ALL SELECT 'Chapter Navigation Test Story', 2, 'Second Existing Chapter',
           'This is the original content of the second existing chapter.'
    UNION ALL SELECT 'Repeated Chapter Test Story', 1, 'Original First Chapter',
           'This is the original first chapter.'
) c ON c.storyTitle = s.storyTitle
WHERE s.createdBy = @uuid;

COMMIT;
