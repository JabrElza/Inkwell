<?php
// INIT
declare(strict_types=1);
require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/../backend/Response.php';
require_once __DIR__ . '/../backend/ChapterAudioStorage.php';

// FUNCTIONS
function sendJsonResponse(array $body): never {
    sendNoCacheHeaders();
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($body);
    exit;
}

function createTestUser(PDO $database,
    string $username,
    string $password,
    string $email,
    string $firstName,
    string $lastName
    ): string {
    
    // if username or email already exists, resets that user to the given details and returns its uuid
    $passwordHash = password_hash($password, PASSWORD_DEFAULT);
    if ($passwordHash === false) { throw new RuntimeException('Unable to hash test user password'); }

    $existing = $database->prepare('SELECT uuid FROM users WHERE email = :email OR username = :username LIMIT 1');
    $existing->execute([':email' => $email, ':username' => $username]);
    $existingUuid = $existing->fetchColumn();
    if ($existingUuid !== false) {
        $database->prepare(
            'UPDATE users
             SET email = :email, username = :username, password = :password,
                 firstName = :firstName, lastName = :lastName
             WHERE uuid = :uuid'
        )->execute([
            ':uuid' => $existingUuid,
            ':email' => $email,
            ':username' => $username,
            ':password' => $passwordHash,
            ':firstName' => $firstName,
            ':lastName' => $lastName,
        ]);
        return (string)$existingUuid;
    }

    // generates uuid
    $uuidBytes = random_bytes(16);
    $uuidBytes[6] = chr((ord($uuidBytes[6]) & 0x0f) | 0x40);
    $uuidBytes[8] = chr((ord($uuidBytes[8]) & 0x3f) | 0x80);
    $uuid = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($uuidBytes), 4));

    // inserts user into DB
    $database->prepare(
        'INSERT INTO users (uuid, email, username, password, firstName, lastName)
         VALUES (:uuid, :email, :username, :password, :firstName, :lastName)'
    )->execute([
        ':uuid' => $uuid,
        ':email' => $email,
        ':username' => $username,
        ':password' => $passwordHash,
        ':firstName' => $firstName,
        ':lastName' => $lastName,
    ]);

    // placeholder description
    $database->prepare(
        'INSERT INTO profiles (uuid, description) VALUES (:uuid, :description)'
    )->execute([
        ':uuid' => $uuid,
        ':description' => 'Sprint 3 test account.',
    ]);

    // returns the uuid of the new (or already existing) user
    return $uuid;
}

function createProfile(PDO $database, string $uuid, string $description): void {
    $database->prepare(
        'INSERT INTO profiles (uuid, description) VALUES (:uuid, :description)
         ON DUPLICATE KEY UPDATE description = :description2'
    )->execute([
        ':uuid' => $uuid,
        ':description' => $description,
        ':description2' => $description,
    ]);
}

function createStory(PDO $database,
    string $uuid,
    string $title,
    string $chapterBody,
    ?string $genre = null,
    string $status = 'published'
): int {

    // returns 0 if UUID is empty
    if ($uuid === '') { return 0; }

    // if a story with that title already exists, resets it (and its first chapter) to the given details
    $existing = $database->prepare('SELECT storyId FROM stories WHERE storyTitle = :storyTitle ORDER BY storyId LIMIT 1');
    $existing->execute([':storyTitle' => $title]);
    $existingId = $existing->fetchColumn();
    if ($existingId !== false) {
        $storyId = (int)$existingId;
        $database->prepare(
            'UPDATE stories SET createdBy = :createdBy, genre = :genre, status = :status
             WHERE storyId = :storyId'
        )->execute([
            ':createdBy' => $uuid,
            ':genre' => $genre,
            ':status' => $status,
            ':storyId' => $storyId,
        ]);

        $chapter = $database->prepare('SELECT chapterId FROM chapters WHERE storyId = :storyId AND chapterNum = 1 LIMIT 1');
        $chapter->execute([':storyId' => $storyId]);
        $chapterId = $chapter->fetchColumn();
        if ($chapterId !== false) {
            $database->prepare(
                'UPDATE chapters SET chapterTitle = :chapterTitle, chapterBody = :chapterBody, status = :status
                 WHERE chapterId = :chapterId'
            )->execute([
                ':chapterTitle' => $title,
                ':chapterBody' => $chapterBody,
                ':status' => $status,
                ':chapterId' => $chapterId,
            ]);
        } else {
            $database->prepare(
                'INSERT INTO chapters (storyId, chapterNum, chapterTitle, chapterBody, status)
                 VALUES (:storyId, 1, :chapterTitle, :chapterBody, :status)'
            )->execute([
                ':storyId' => $storyId,
                ':chapterTitle' => $title,
                ':chapterBody' => $chapterBody,
                ':status' => $status,
            ]);
        }
        return $storyId;
    }

    // Inserts story into DB
    $database->prepare(
        'INSERT INTO stories (createdBy, storyTitle, genre, status)
         VALUES (:createdBy, :storyTitle, :genre, :status)'
    )->execute([
        ':createdBy' => $uuid,
        ':storyTitle' => $title,
        ':genre' => $genre,
        ':status' => $status,
    ]);
    $storyId = (int)$database->lastInsertId();

    // Inserts a chapter into DB
    $database->prepare(
        'INSERT INTO chapters (storyId, chapterNum, chapterTitle, chapterBody, status)
         VALUES (:storyId, 1, :chapterTitle, :chapterBody, :status)'
    )->execute([
        ':storyId' => $storyId,
        ':chapterTitle' => $title,
        ':chapterBody' => $chapterBody,
        ':status' => $status,
    ]);

    // returns storyId in case you need it
    return $storyId;
}

function createChapter(PDO $database,
    int $storyId,
    int $chapterNum,
    string $chapterTitle,
    string $chapterBody,
    string $status = 'published'
): int {
    
    // Check if chapter already exists
    $existing = $database->prepare('SELECT chapterId FROM chapters WHERE storyId = :storyId AND chapterNum = :chapterNum LIMIT 1');
    $existing->execute([':storyId' => $storyId, ':chapterNum' => $chapterNum]);
    $existingId = $existing->fetchColumn();
    
    if ($existingId !== false) {
        // Update existing chapter
        $database->prepare(
            'UPDATE chapters SET chapterTitle = :chapterTitle, chapterBody = :chapterBody, status = :status
             WHERE chapterId = :chapterId'
        )->execute([
            ':chapterTitle' => $chapterTitle,
            ':chapterBody' => $chapterBody,
            ':status' => $status,
            ':chapterId' => $existingId,
        ]);
        return (int)$existingId;
    }
    
    // Insert new chapter if it doesn't exist
    $database->prepare(
        'INSERT INTO chapters (storyId, chapterNum, chapterTitle, chapterBody, status)
         VALUES (:storyId, :chapterNum, :chapterTitle, :chapterBody, :status)'
    )->execute([
        ':storyId' => $storyId,
        ':chapterNum' => $chapterNum,
        ':chapterTitle' => $chapterTitle,
        ':chapterBody' => $chapterBody,
        ':status' => $status,
    ]);
    
    return (int)$database->lastInsertId();
}

function clearStoryAnnotations(PDO $database, int $storyId): void {
    $annotationsTable = $database->query("SHOW TABLES LIKE 'annotations'");
    if ($annotationsTable->fetchColumn() === false) { return; }

    $database->prepare(
        'DELETE annotations
         FROM annotations
         INNER JOIN chapters ON chapters.chapterId = annotations.chapterId
         WHERE chapters.storyId = :storyId'
    )->execute([':storyId' => $storyId]);
}

const SPRINT3_SAMPLE_AUDIO_BASE64 =
    'SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAA'
    . 'AAdQAAJIcACQsNDxEWGBocHiAlJykrLS80Njg6PD5DRUdJS01SVFZYWlxhY2VnaWtwcnR2eHp/gYOFh4yOkJKUlpud'
    . 'n6GjpaqsrrCytLm7vb/Bw8jKzM7Q0tfZ293f4ebo6uzu8PX3+fv9AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQCmg'
    . 'AAAAAAACSHniCJIwAAAAAAAAAAAAAAAAD/8zDEAA3YSqRfSRgCCuW20ABGjRo0bewgjFYJgHA2GyduZwQBiXB8Hwf4'
    . 'IOwfP8MSnKB/g4cxAD+sHDmIAf1gQ5oD/QovMAgNpP3J0TH/8zLECREY2nwBnGgAiMDBT7awZQFxQFDFU2NOgwwWDB'
    . 'K1KgMkhByQdIK6Cs/jiGGEu/JEeo9TL/LxeMS6XflgaEoS/g0JToNVxoWuuySA//MwxAYPEFosAd4AAARgSgWGBeKI'
    . 'YNoeRh+gsGFyPIZYZKx/wrsmXARaRDmGAqAYYGoHwQBeYBAAZd5pbJef//0f+pUSP/errRjAVAns//MyxAoOIP4YIv'
    . '7EZL6qZAoACMAsAHzeXCa4DiIsPKheaTT50VNNP9/t+nT+N/xsiz/Za/9vn16lOaBFJhEmA3WekwEcHeTSYagBMAbA'
    . 'Fv/zMMQTDdhKIFQH9Ag1zkhhB8YaEs2hNHYCNNNmo3f+uhnfqrvd/FSd57N9nH269DHqgAO3Q7AoqKFjAsE5aS7Sxj'
    . 'AIAJP45j4PxUk8s//zMMQcDGBKLZQ/siTXui2ntPq3cQ37P/W//Tp9neiroXjqgKWbAVqUA0ybmFbmGpEmAKgDBqAp'
    . 'HKCgKJCFtpDRhBtdhLTmft1P/9u7Vv/zMsQrDGhGJOw/PiDOvx13s+t1gAAckkTckAEuQUzq5UzsnyDXLdnuPWxCqP'
    . 'uuyX3/+S/3vsX1f2lvdUrAARpZE4GioFTIMsZU5KpTAJD/8zDEOwoYPlpeDnoiEj8PfvCAblIwNO2hjY+dv0VfXbf/'
    . 'do/2Df/9vo2VgAEacxOBRahYyNKWGuUqYwBgFT7ahyBwNKkn5nrI/Y5Wvrr/8zDEUwvYRi20PzwgN3X/0Uf9v6/7PR'
    . 'tVwAAV4h/LvuAMszBxqaljK5jR3KzSCnbXHiu3J4qpHv9H/q7PF/FtX9X66CKwLH/vV2CjOV//8zLEZAuQRi20Pzwg'
    . 'VAV3IBjAEACs0rYxCOUDQOabFrI+rb6d9ha1u7/RI/7j7Wu2dn0fqYDriIgP3lvUAme7soEu1AKYAiAXGkxmbZyQ//'
    . 'MwxHcKwEJSfg68IEhS06Kzwxt/FMi1dO3qd7/kf+vM//b7N6qAY6sB/71uAjS2lRVVMWyMAWAPTUjD1A6gkOBNNh6d'
    . 'Hsqzjl6nSkh6//MyxI0McEYkUuf0QL/Yqn/u0/c72e/O1UZf+6zwmuewXiTFAAACYA6AmGt3pFZ4SAYJYM/MuvaOt2'
    . '+r3os7/vxeT3/Z/s/Z+xAxwAGTBv/zMMSdDIhGJPTn9ECQP/HKrEjRldUFXcX+MAOANzRQjoI4QdAc4sPWR7FbvQ9H'
    . '7G3/+S/52sVo/3IEXWqAA/YysB+gQmD+JMsZiKJpgP/zMMSrDMhGIOzn9EBIGB9j6WnqIla70ttOO03qbtp027r/sv'
    . 'yX+RfX6eni/021GEOPyx1VfY2dtS7KRQFAAjAGAFk1UxQkOwVCAy6X6v/zMsS4DHBOHALn9EBaPDmxpla+Y7bdbv9N'
    . 'Gn1tFNPr/ItrTW1Ky5ljTMhMFLCgDACQAADAAJgBQAqYBiBKG9PvWJxpcYcBopMth6yhTN3/8zDEyAzYRiWU5/RA90'
    . 'R/Yqs1L71tl/ExavdtU4+SreKy4T3otWLqTZqW+3zFgeqApOBtKAxhGCGqasSQTGAIBuexnMh3Dp1O7GrPS0j/8zDE'
    . '1QyYRimUP7IkFlfH219y6P+pSne3R27v93tj1Ud3ljKmUmCuhKwCAFgMAAmAEAC5gFoE8blvAqnBmRhgKkUzmHrKFM'
    . 'VnOva93an/8zLE4w3oRhxK5/RA5u+rXvkzFZ7X+/bbQf9CnDSUylyGMG53W0ri+UVkIo3r+1X2N0X0uikUBQAQwBIB'
    . 'lNK2WXjlGy1zEX+pQZPXNk60//MwxO0SaPoQAP7EZGvWcHvbU+3n8vTUj6QNp7tvSmzwgoCaRogO7/eUMmz54hspqD'
    . 'AAMwA0BWM/LUDz7UQAs6jNMG3FF2eQNStjIt3///MwxOQMkEoo/C+yJOyTFdbUpsbQ6xfZ7EblvjgV/L8qVlRguwQi'
    . 'BgBkDAAxgBIAwYBMBVmzDRPh8HJiQiKrWoZrMKKe1nf/2am9tf61//MyxPISoVoQIP7EZHFWZlRbttpukGxzq5PA3O'
    . '5gbVe6McnugPukqA7v+ZQybXkCA5TUGAAZgBIC0Zzmpqnmsg6zqGaYmZvZGuTbRImplP/zMMTpDmhGHDLn9EAliwaj'
    . 'Le1Ul/zFVmVt7EBuypCp6sAHrtXVbgBrEca6/MPOEIgFTV2h2BwAL/UoMzSxljZUui5rn4rrd/itH9SANv/zMsTwD0'
    . 'BGIPTn8kCfUx9lKdSYsLjTFYAGjju+40z+nK6oGApACAAA0wBECENDhb7zAQQCgsqsM7MqquV6bUbb6udHdjLJVn+/'
    . 'G699NTr/8zDE9RHBUhAA/oRkzcM0VPrYLZV9qVMNcnFyCv/mVlnRg5gPKBgC0BABxgBYBAYBIBpmvBU8B5pZhxiCVl'
    . 'T63Bws22y9Nu9ZOz019cj/8zDE7w+gRiD05/JAGEaV1aZb7+jjBf3MXDL6DsadKLQFZ2BnAxYrVdc/l93TsNUDAsW9'
    . 'MAAAEzAEwJ40O2CrOGyAgNTJwZVdzM/p5GX/8zLE8Q3YPj2+Drwg62UMKVD2N7y0j91Mg1ZjpFHSysnbXxff7v2XeM'
    . 'GaBawgAhBQAMYAKANGALAXZo8UtEcZ+ARCcrSojUYzdOyt8zJd//MwxPsRmPoY6ufESGiffZOkwu/rTt8vF0k3KcrH'
    . 'nsOUFyo5UdtH0cikkoACZhJHfy/KWn13CBymoUAAwCAyGTcrR570jy4URrEzICY8//MwxPUTKVIMAP6KZP+Qcrhmzv'
    . 'V/akn/nmWqpp/s+/dVgMj9b7ZfowWwEDDgBkt8AQBIwAoClM0Uhpjs3Coi0XSjtxnKluza3anWvbX+//MyxOkPAE4U'
    . 'AOf0QNqOemGJ0xizz/JLmtp2QO17myx1PfLqNDX9xyfk7i4hINFvQAAJmADgUhl18PScuwUFWk6Mer273XLzERpy3M'
    . 'Dklv/zMMTvEilaEAD+hGR5fVb6VEvV5psh59z/bbU20apH95lefowaoDjDgCUHAAxgAIAwYAQBgmXSTbxpoYVEJ6t2'
    . 'gmYIOz2uVdfS63dVf//zMsTnDYhGIZLf8EC2q9KiOtvqnqy1GHvAS6cqZ1d4qg5FNKGL9w3/7y1ApguoFALADRdECA'
    . 'CZgAIFMZFTEmmrsIhV5PDHq7jOT6/9dO3/8zDE8hEA+hTC/kRkrf/1EVTT/91dBttVzZmouy7q9W23oh5RJH/zuMiO'
    . 'NFseAqdQVACAoA9mKvNQxhSozN1gqhqBkyhdSiBxfu8ASH//8zDE7w8YVhQo5/JAVqO/4aRS6gNu72y3r12AmoKxrf'
    . '8vzpxsdDwGTpCwAOFwHow/dqbBMiOrdoJoK+Zlb3NMVoL1Voe9mp7tvcuIpT3/8zLE8xKBVhAg/oRkRJJI1NbYr77b'
    . 'N1gVQj8sb9E9x/AeiwxBwKAIBACAOMxBKzkAACiMgBybrRoNiAgdpCqyK7yLykR3ei5Kv3T0Har9//MwxOsPMVoUAP'
    . '5EZO9jeiLQdibDrXi+FH7Gk1LgFIxkOPD7eJRZCv/+W4QPBeQ8ANIDQYAJiMCoMBLinx3ggFUefGSSsWM6Utv/pp99'
    . '//MwxO8OKEocUufyQL9fH77fr9ajihbSrS+0WyaLU1bGrqVtO8+87OPOfwGg8MQgFAUAgEQHGYdXZzCEBRKoAcn61S'
    . 'C5QIHYpWIie1k0//MyxPcPwE4c8ufyQKr2sVqEyaZRRX7bNV1tZ9RXalM9e5TnLWeY14nXnrNFIRXgAAnhY7ms4A3o'
    . 'Jbk9mIlgAYw0GSWeUNzbH0smrbplKP/zMMT6FBlaDCLnxEijbt/9eT/R//r9LWMEyv/Xb0DmDXARxQAShwAEDQBYhA'
    . 'wzHt5z4xcMcEKztggOUCBbUVNKJT1pMq9qXmr6jfW65v/zMMTqD3lWFAD+RGT6JlGIPHDxMpuR55mlD1cyhaup5aoX'
    . '/3lt+DBrQLcoAIy9IUAFxQDAMmgnGTKQhkSqg3eISsPijqqVmf6673rdL//zMsTtEqFWDADnxEj1bsGKxU32622W46'
    . 'nr/7NvsbvM7619PEEudFj2JS1Rvv50j9ncl8TBRHIQgBwjApTKAYiY19xQRfbwROUWLbpeLSb/8zDE5AtYQkp+Dnwg'
    . 'wVtO3VaohT+Xnyh131S66PXzuWp1VJpcyA/+8tw4dBYJMD01REAEiACMMoSdyzYqQRswgOIU9uw8BVXxr3yHQvn/8z'
    . 'LE9xHRVhAA/oRkGv+5TrSD0sfAjqPsRtr/MiUNvof/O2H7MFuA/iIAUSSEYAcDQKMzOWGwOfUQBLzdCJygAFs/en/R'
    . 'eqPrUi9r6Dj1//MwxPESQhoQIP6KZKqLq3jDbiVc/6Up+AvXNtZ0Vf/uFtyDBoQUcaAI0RREAJmAAAXRoHUwefHwNJ'
    . 'VUaW+kbD4o7KlP7dN6Wvf+buG2//MwxOkO4FIUQufyQFai0/7K0XU1m/bWr7aub5n603k8QvI78Sr/5nSOWYM4CzCw'
    . 'BAiMKgCRgAoFyaNjLYHBfggMqu0iG4wACyP/vS+m//MyxO4PMFIYLOfyQLX+r75s5nXT3uyza6ivt3lVya74oxHlmd'
    . 'L4+ofz8Kd/DsdTGgmpEcADTAAgJw0MKC5PzIGhrQdOGI3T3nqPqWQuef/zMMTzEAj6FAj+RGTUkVdPJOVun0WF32N+'
    . 'AnfpeX219vSmgJaEWA/9bwjZ8XYkA2yHYEgL5mDquwcrKPDhwxK6TA0nR80kkw+l0pu/0v/zMMTzEeoaEAD+SmSCX/'
    . '3e3T7fUqK1gIj/3hTsoMHHCAQ4ArQhHABUwBQDMNjKpYz0RjBi0eGVuw/4HFHQty2z6Mlc1prlTt5MgYRKzv/zMsTs'
    . 'EKFaEAD+hGTb1WV+rKCX6J6a0K9m3N7GttSrW8QDfKeT0sjiqhhhDX8zwds5NZhYCL+KoAIYAOA/mjbtyBw0pbBc7s'
    . 'RuUUlt1lb/8zDE6w8wUhQI5/JA+8fF39ORhHb6J27/QmR+U2YCQW16KoABGpCXPAzzgBg6hPtvIWqhYCg4fMXzgBnc'
    . 'Yp6gP4iYfJdV/rZZf/5D/U//8zDE7w0YTiD03/JA3ms4u/2/5qr+4Zyhh5g2AS0DgCBJoqACBgEIGCbnTOxH/hmKEI'
    . 'S2GOXDAEF2RT7Knf0q0pERjXL920By7Cq03xP/8zLE+xTKGgzC/oplCwAHCgZUmFLjSklCdzXDwDnSA+dYhNltCBH/'
    . 'nhTuAYKCDwhgAWx0lABzAFAIo1z53DPAqAQdYRy38jYGQ67pTNu3//MwxOkOkFIYSuf0QN/1bt5NR3f0/23sYWnu4j'
    . 'yG1i6LnVH0b3GyqBhDjW/zsOmcO2gcAGrkAAAYAiA5mqcsyB10JaBd7+RuMUlty05l//MyxO8MkEYxvBewJM/F0Id7'
    . '4ts713X/6hah/PBYvRgbYtuLJYEB7/cKdpBgmIQSEABbHB0ADMAYAgjZFHHk9SYBC1SOW/kbAxB2Sh65ff/zMMT+FC'
    . 'j6DAD+imQb6I3q9bfURX5mqsOWo9QlpSrkavXRZZalN+/zlDSzBKAhoIABGpjAAEYA6A/mz4t4x70oGGKbtch+MAAt'
    . 'nV75vf/zMMTuEUFaFEL+hGSPZbNXsn+vUaqz1FWNUK7F6MaK7E29dqf1qoAC1qjP/wp30Nr6dDd7EyzAEAFg1JxTTO'
    . 'kULfsQf+MU9cMjIuPQKP/zMsTqD3BSGErn9ECMipHRQxQ3+1cl/vdXxxnp5HoZsj1YD/wzqOmbQ2iCjzp6GAJgKpqn'
    . 'Kh0dcmEAGXu5G5ZYD0XtRYhq1t7orVro55X/8zDE7hCw+hTI/oRkDH+THkVu62MfVs44ctpo1SVj+t6rtwM6YDLtvI'
    . 'keYA0AwGxrLK56jAQLVw78ORunwvarkEC+8uqVaH5Gn3dQx3//8zDE7BBI/hQg/oRk0di9Hr7OxKpMQYABJHQY5QBk'
    . 'oEzVuJrk++gFAbO52dYFAjsEh+ktghvIEcvYhNCRz3d//kBYVtYKL34/FdqSlU7/8zLE6w6wTh2K5/RAiXAojcgI1R'
    . 'hKwGet1JteBgkIWOAgAdlhbswC4B4OHSbBzmiIFE6VjL3cjYGIOhuRaM1kybs199Xa9zajlf7NU9L5//MwxPIPaE4c'
    . 'LOf0QFoYdW9d/TYk9Cv6ZSLzVVVXYIa7tpvNc+eAX91nMMzMDuCei2jlomGATgMJvKK2YcSMg4YUvcR+4cADtZfp9a'
    . 'a3//MyxPUOCFIYSO/0QP66V8K3U3br83H3O9Q1st8ir1KTatgshKqAVq4/XcK7wGqfaiu/iw5gDACAa+ghnnkFBwtk'
    . 'j9xSX0+F6FKZXYFyjf/zMMT8D0hGMb4u/CBK0TyZL89tLj3f2PSjprX67kJ5JNWBEEf+s6jMzA1gpItg7aRBgFYCub'
    . '7ypqHHioQOJ9tMfuMAB9nrf7r9umv+if/zMMT/FQIeEEz+xGWwlWp//0g3JlsiTXdyuKmNvS1g+oC1Ki7/uE2vgwO0'
    . 'MBAoAC4CC5gGwC8cjotHnUDAQVoiMnfiHwMjzd/eZM+7U//zMsTsEAlaFMD+xGT59t9BKfk0bo1tRvQxxSBs97RBUZ'
    . '1HlYD11aAAFrdnVrQB2cBmQ8SjOkR7Nr09gaATgS2CYypTKdNf7iNX6PR/tGn/8zDE7Q9IUhzq5/RAi/93s/vVK6Iq'
    . 'A+YTBQwIMIPR7gBa5gDgBYbK4bEnsBCw9fj9xSnp8ENPQBHCpo0FwTFVKeo6yR+KMqqdbXxVoUP/8zDE8BCJVhTK/s'
    . 'RkFFqo1LlUF3PNElXCif3qvMLLMC+DIAoABM/QMMA7ASTl+UrY7MPDDBGtmjrw4AByGTevoxfkqj2/9NxVre3/o4L/'
    . '8zLE7hDJWhAg/sRkc1KnjmieQzAu6dVW57pULoagw4itbLH63quzwyBmlCe+CkzAJgCo3ZI1XOEAhYbWY68Ul9OEXH'
    . 'LE3r1U+Ulw762X//MwxOwLUD5GXh68ICpF/d9l3zhlXI8Uc5gxF+8LswtswJ4MyEAAIxkiAADAPQDk5sM/iO3BxIwQ'
    . 'vZo68OAB7o5d6vtIYh6ovv6Kluo3//MwxP8SAFIcVF/0JE9ulHk6DvQT9Qs1FHtX4U7NhBg9FH9b1NsIMebREYAs+S'
    . 'zMAyAJjiUDJ8BAng0ATpwN/AkbAySLvW3m9Fsn7J9t//MyxPgSMVIQAP7EZEZtqev9tR0ehS7nlo5KSmx61fc5qNtK'
    . 'GTESA/eG5hn5gKwT0jI3VQkwCsAXN5XJ2geJjw4q95IHlgQ9Ula26WL27v/zMMTxDrBOGCrv9kCt/d1lTQYn92G1+r'
    . 'WxJdeVfySMnepLEPUqLmbAUoRg4YB6EWplvEq4wCIAKNrKHgw/QRE2KPfIKeuchBL0wlbQxf/zMsT3EbFaECD+xGTu'
    . 'Skwpvq3qkvnLbWLZ4uwx0bq40XClEaiP/W7jRzDigklGYpmmAVgA5vVo5wHi5EOK1vJF5ZUCyR9rdB+CStKi+p//8z'
    . 'DE8hDpWhQo78RI0U3gWJHKV9rEvd9r/Zq2rTVx+t6oWMGGNxkoAryFgAIwDYACOMUGlRIFEJgCtQhz4El4ciu21TNo'
    . 'r9HXVbrzedv/8zDE7xDw/hhU/sRkQeqf0e1JavGqvsZDcuYB5NTaKXqWHiK73D96gALbIqA/8t3INMCaxjD6r1FgCs'
    . '1N8LII1ZWAbPB0/YCLGS0enxT/8zLE7A9oThxMV/Qkq1P0v/2Kd/mcy2tLqFObWO0uoUK1MLn7uSVRwwJ1EsAOmkGA'
    . 'BxEBCHQRBiJQC+FABsjC1N7IuBkXZNX1saT6rr1+//MwxPAO8E4YSu/2QLaDZVYvPJiOXHIJkpK4BzXnDy7mdl7XIU'
    . 'TVOvFqA0UoCpKDWMacFWEeAKjU6QDMnVFAFs8HT9gIwMyPcyLMQ8+U//MwxPUS6VYUKu/ESFAARMyX7a6j+j1XI9Fa'
    . 'vVX7iKpG/zuUKjRgZp44A6PQOADjAQgAE6CAOSEgX0iAOkWVPvZLw4KqMiyOz7P9bol1//MyxOoOmEollOf0QPvtVF'
    . 'Gqi7+1ujq8e1y1LbShbEBWtjpinSN0iYshRGoKJQiQH/rdx8TBvqUWZSlaCgDo18UNzG5RMJY9CZ+wEbyxcv/zMMTx'
    . 'EZD2ECjvxEgqPbovRL6ZD+my//H7P9+vx91lAacOfvUy1QwqoVBlW4IAAjALAAs3sQYQDRUeHlWudIJfXZdokSTooR'
    . 'G76Jb2K//zMsTrDkhKJFQ/9CRy7e2K9gSlPCzwtclO3quV/erskUdMVdIEYDIJQEAImAhgEBz45OCAgXoWANUSmovf'
    . 'LAgNDql6a1otV1PbZVpdu1D/8zDE8xMRWhAC78RIfYysC3MiRtz2JVEpJD391pz2Ij/chYAAHFAgqAoqKIDDE/bi7S'
    . '6gEAif7iRwsDqqJ7Z68F2dmRl1opovVv/3tR//8zDE5w1oSiB05/RA/q2p6O9n96pkO7/c0o6YD6GfBcAGL+mAEAAZ'
    . 'gIYBkc6maQndgwcaoXNBhcsCA08qettPV/bldefBjt/pTk3yCdb/8zLE8g9QThhK7/ZAXI1yp211epla4o2fQY7Rag'
    . 'GhqQOa3q62IxWiVG1YYuMYBEAPm0yE9AH0ixJfrzSa2LNK1K7z6BvYJ2HrftNsQdU5//MwxPYR4P4QAO/ESKwMPKnV'
    . 'INmgGg5yT0tat16nlYsxJWopoicD/1u49JlXsJVLlQAmANgDhrepMmB4Q0JZtAtHYwasVkFdkW3MpMVu//MwxO8MiE'
    . 'YtvD88IPGBrVEf1bCTHPrk877E+ZKMRf1vUytowLAMpBAAKXCMALABjAQAE05k5GcO0EQgyQNZtCZ8OCmRre2/tWVG'
    . 'un/7//MyxP0SIVYQKP7EZAmy2tb9JWPQdGtx5VsPqQkKVsxl5ylBujasRO7y3QMJMCnCugaAAISTABgAMwDUBGOFBQ'
    . 'qTmQ4MJUum1kVgIWX6ff/zMMT2EdBKHFTv9EA//t+9FwjG/bnbX6in9m+pRPcvLXa6N+hFx1vVCsowNAMVAgAKWyMA'
    . 'LACDAPgFs5WhRMOwFwcZIis2hM+DS8qdkf/zMMTvDyhOIFTn9EDp3tsVO3rP2o/tpoqvfagM2mO+EXqQz1q29SBRYs'
    . 'pkYoBmhIgP3+6zwmeeEl8sKXJMAZALjV5TMk7YISCsmgWewP/zMsTzEnlaEAD+xGRW5HfXz61uiPI/amus598VQpkz'
    . 'Td+r888UgAFmAMfreqrxGmP6X9UCLJGAQAH5sSB7MeoWHDl6v1O2xYmgVRoFtq//8zDE6w/pWhQA/sRk0Wy1H+Nd6m'
    . '+9LP85rdS+SlqAA/oSoDL/3cgkzrelAl2oSTAEQCw0psx3OSCQNadFbQxtGfqYM5Ts1v+ZvXIf9m//8zLE7BHpUhAA'
    . '/sRkqrXYnt5++edVCFGP43JlfRghAXGYAEAClpjACwA4wDoB3OMWZGjpCMDFSFLJorPqYuqa7rbJfauRvolrVbp62T'
    . 'XX//MwxOYOgEog9Of0QKCHLQ+vLmUk1Hyi1mGuj8No6BGLxqocUf+t1m4mBnhExaZFUwAAAFMAlAWDagVCs+pYHEVd'
    . 'OrLryF23r+mnR7fd//MwxO0OcEodkuf0QPKy9Rueqvusr2oTZLqMH9m/2d7hiFUdY4/8cqrxGuuqXhTGAoAEYA4Anm'
    . 'thJMx4CIQKYK/U7f2HIxj3Cq9dl229//MyxPQOCEYllOf0QEM/8R/vpdUqp1KKEdgrRqYpMHXMsZUzEwQUJaAQAMXJ'
    . 'MAEADTAKwHI3N9jHODIAMMp1OLD15Cvouep+lHtR+np59f/zMMT9E4lWECr+xGQEX+nN01XH+LZgywLEG32JR666qa'
    . '0KTEFNRaqq4AAt+/lf3ABzyMlHltNGkjTR4QORpl1k8s9bb0Lt9xjv/8n/o//zMMTvECj+GCr+hGRn/7ddlV3+fVlS'
    . '8TXW7DA0BDAIATAEABswD8CqOORiSzApwDgwBYAFLtLpfqyYRMVK7P7prvNNJ62M7dA2uis+Xf/zMsTvDvBOHErn9E'
    . 'D5lSJ1VXa6aGI72vVFVCu3W7tvuYu8Qzu+R5u6Fd63qldI314wcAUHjAAQAgwB4BtNdYX3DyHwUKWK70tHhUVt4/z/'
    . '8zDE9RGZWhQo/sRkl/Wbv/TEjujYv/o+zp1q1j+NMtE2Lr4wPAQwEAEwA4AdMA5AtDhdZD0wJ0A8MAUACUATEX+soU'
    . 'zU/9FatEMmTo//8zDE6Qq4Pk5eDrwgms+Imt9OqtLsuGbF1suHirDTWGLUoaYFI2gmgWStCBRx/81i+xgcgMOW9SKA'
    . 'oAIYAoAxmmWLBBzDZa5iL/UvVM3/8zLE/xXSHgwA78pJr/pZf1/Xlf6t/9U/43/Z/yfiWn2PRYI/eWNM4JgnYPgCgA'
    . '4uKYAIAImAQgRhr/7qGelUYYCoM5MaxRnIm1Ps/366//MwxOkM2EYYAOf0QHW1k0YbnX6fqyQWxcapKdxMZ9fQq6g0'
    . 'hqRVPvXMqrhHQO2CgiXGMADAEDAHgI81wx3gPEtMKAUFcqMhw0P1VFZx//MyxPYUQVoMAO/KSGLkU7GJaow/rbcuI2'
    . 'da9T2Fde1DifZdR2rVBaONf+OTsnHcUEAZACAAAswBcB8NNdauzATwCQsyu5yZVi5X06bab//zMMTnDelaHCr+hGQi'
    . 'Jqx0+Qmbp//76aD1+5iBiDS/tLXZ9iHtHD71qgh/95WXaMFOBrwcAIlrjAAwBIwBoCVNUKfADsMTBglAXajOTP/zMM'
    . 'TwEXFSFAr+hGQ7app6236En3pfS2qD/bNdHbn6js+nP7VUbpyrxfkO5FUkEa/8az+nJ7EEApACAAA0wBMCCNGHbpzA'
    . 'RQCYsqsM7P/zMsTrEBBGFCDn9EDKtuV0fe/7/f7e3p4//Ut91SmJo7v/U9+qhaqAYt/vtV/jllNDASgCAIAYYAgBCm'
    . 'hGOCB/Ulllyu1KdAIwE6qCTl3/8zDE7BEJVhhK58RIoRa/udB/9/Wc/1qs09fqq35SJfYsf/eZP6cHhwkAkfQQADmA'
    . 'EgORm0bHud8Bd1lUMzRMzOIsF3pTJiNUQgBzGjf/8zDE6BEJWhQo/oRky5us8BpL+kuKDzI/3t+fteeCTRkn/+dsuU'
    . 'YMwC/g4AhBQAMYAKAMGALAXJpaUq4cx+ARCcrhRG4wsyEe+z7We3T/8zLE5A6I+hgq58RILbeqHy+6jvd2bbb1ugYn'
    . '3frs5qBNdNnHoYA4njdgbzAJhKg+L2a6lSFQOjbx8jNaGAw1KaxNy1sMZvSlPZXu/8h9//MwxOsOMEoY4OfyQFfpQY'
    . '/+xvqW/vLUtcYwd4FxBwBaBgA4wAkAgMAYA3TSJq245E8AjkbWlQDUGHYzK6L+jVTy931eq5XhBjbaXqhT//MyxPMQ'
    . '+EYcUufyQN7MkEc7oIuk0Hd0dUtCkcghrA8fcwOVwADcfR+BbcSYTIMS9mupohcDo1ufaTGhgMSmbhN0bawUSKCFqm'
    . '+1FX/yP//zMMTxETFaEAD+imToebR+35+5djVrKrI2Ap33iSlBgFASGBQAMYSgFpg3ApGBGDaYWQIRiTlImaF4EYph'
    . 'IBkBCWGEICYYEQCJgggaif/zMMTtDDhGLRQXsCQA2jOBgD4esMr7O3r3yP+rf/83dv/X/cgETJKCz9S8WHwxRC8FA2'
    . 'ZopKHEuY33aY9FMZ6IibPAqTBOY3COkcIx8P/zMsT9E9lWDAD+hGTAsL+IMJ8igGrYIXBfHkQc0AGCFzwgT2s4e6Jq'
    . 'I8HB/e4uMXISg6yM/vd+MsQ0niDERImS///5UJ8zLhfMTiy7////8zDE7w1ARi20F7Ak/6TGp80RkAwqbkkMptF2Gt'
    . 'NWUYVG9yFKexcpS6VtZfmAlhnJltWUxmzchp/iLV5lgYBI0lTzziQCBrPCI98qd4n/8zDE+xPAWixVXhAAakxBTUUz'
    . 'LjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/8zLE7Rz6Om'
    . 'QJnZgBqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq'
    . 'qqqq//MwxLsOELZUAdgwAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq'
    . 'qqqqqqqqqqqqqqqqqq';

// puts the sample .mp3 on disk for a chapter and records it in the audio table (safe to run again)
function seedChapterAudio(PDO $database, int $storyId, int $chapterId, bool $hasStoriesColumn): void {
    $fileName = md5('sprint3-sample-chapter-audio') . '.mp3';
    $directory = dirname(__DIR__) . '/uploads/chapter-audio/' . $storyId;
    if (!is_dir($directory) && !@mkdir($directory, 0775, true) && !is_dir($directory)) {
        throw new RuntimeException('Unable to create the chapter audio folder');
    }

    $bytes = base64_decode(SPRINT3_SAMPLE_AUDIO_BASE64, true);
    if ($bytes === false) { throw new RuntimeException('Sample audio is not valid base64'); }
    $path = $directory . '/' . $fileName;
    if (file_put_contents($path, $bytes) === false) { throw new RuntimeException('Unable to write the sample audio file'); }
    @chmod($path, 0644);

    $database->prepare(
        'INSERT INTO audio (chapterId, storyId, fileName)
         VALUES (:chapterId, :storyId, :fileName)
         ON DUPLICATE KEY UPDATE storyId = :storyId2, fileName = :fileName2, updatedAt = CURRENT_TIMESTAMP'
    )->execute([
        ':chapterId' => $chapterId,
        ':storyId' => $storyId,
        ':fileName' => $fileName,
        ':storyId2' => $storyId,
        ':fileName2' => $fileName,
    ]);

    if ($hasStoriesColumn) {
        $database->prepare('UPDATE stories SET audio = 1 WHERE storyId = :storyId')
            ->execute([':storyId' => $storyId]);
    }
}

// SCRIPT
$stage = 'connecting to the database';

try {
    $database = getDatabaseConnection();

    $stage = 'creating messages table';
    $database->exec(
        'CREATE TABLE IF NOT EXISTS messages (
            messageId INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
            senderUuid CHAR(36) NOT NULL,
            recipientUuid CHAR(36) NOT NULL,
            messageText TEXT NOT NULL,
            createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            readByRecipient BOOLEAN NOT NULL DEFAULT FALSE,
            INDEX messages_sender_idx (senderUuid),
            INDEX messages_recipient_idx (recipientUuid)
        ) ENGINE=InnoDB'
    );

    $column = $database->prepare(
        'SELECT COUNT(*) FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = :tableName
           AND COLUMN_NAME = :columnName'
    );
    $column->execute([':tableName' => 'messages', ':columnName' => 'readByRecipient']);
    if ((int)$column->fetchColumn() === 0) {
        $database->exec(
            'ALTER TABLE messages
             ADD COLUMN readByRecipient BOOLEAN NOT NULL DEFAULT FALSE'
        );
        $database->exec('UPDATE messages SET readByRecipient = TRUE');
    }

    $stage = 'creating follows table';
    $database->exec(
        'CREATE TABLE IF NOT EXISTS follows (
            uuid CHAR(36) NOT NULL PRIMARY KEY,
            followerOf JSON NOT NULL,
            followedBy JSON NOT NULL,
            updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB'
    );

    $stage = 'creating the audio table';
    $hasStoriesAudioColumn = ensureChapterAudioSchema($database);

    $stage = 'starting the transaction';
    $database->beginTransaction();

    $stage = 'creating users';
    $kathyUuid = createTestUser($database,
        "Kathy",
        'mechalily',
        'katherine@oortcloud.com',
        'Katherine',
        'Burger'
    );
    $nicholeUuid = createTestUser($database,
        "Nichole",
        'password',
        'mail@mail.uk',
        'Nichole',
        'Anonymous'
    );

    $stage = 'creating profiles';
    createProfile($database, $kathyUuid,
        'Hello. It is I, Katherine. Prepare to witness my glory. That is all.'
    );
    createProfile($database, $nicholeUuid,
        'idk what to put here. I write, i guess. look forward to more stories soon-ish.'
    );

    $stage = 'initializing follow relationships';
    $createFollowEntry = $database->prepare(
        "INSERT INTO follows (uuid, followerOf, followedBy)
         VALUES (:uuid, '[]', '[]')
         ON DUPLICATE KEY UPDATE uuid = uuid"
    );
    $createFollowEntry->execute([':uuid' => $kathyUuid]);
    $createFollowEntry->execute([':uuid' => $nicholeUuid]);

    $setFollowLists = $database->prepare(
        'UPDATE follows
         SET followerOf = :followerOf, followedBy = :followedBy,
             updatedAt = CURRENT_TIMESTAMP
         WHERE uuid = :uuid'
    );
    $setFollowLists->execute([
        ':uuid' => $kathyUuid,
        ':followerOf' => json_encode([$nicholeUuid], JSON_THROW_ON_ERROR),
        ':followedBy' => '[]',
    ]);
    $setFollowLists->execute([
        ':uuid' => $nicholeUuid,
        ':followerOf' => '[]',
        ':followedBy' => json_encode([$kathyUuid], JSON_THROW_ON_ERROR),
    ]);

    $stage = 'creating stories';
    $storyId = createStory($database, $nicholeUuid, 'The Tragedy of the Clinics', 'The story begins in Chapter One, which you are about to read. Sarah Chen, age thirty-four, walked through the glass doors of Riverside Clinic on a Monday morning that felt exactly like every other Monday morning before it, and every Monday morning that would come after. She had noticed this repetition before—three months, six months, a year of Mondays—all blending together into a seamless tapestry of fluorescent-lit suffering. The waiting room was already full of pale, exhausted faces. They all had the same look: the look of people who had tried everything else. Sarah typed her password into the computer—the password was "Compassion2024!" which struck her as darkly ironic now. She could already feel the weight settling into her shoulders, the familiar ache behind her eyes. And then something strange happened. The clock on the wall seemed to flicker. For just a moment, it displayed a timestamp, and coordinates, and a line of garbled text that looked suspiciously like code. Sarah blinked. The clock was just a clock again. Was she losing it? She had been losing it, she thought. Or maybe she had already lost it months ago and nobody had told her. Her colleague, Dr. Marcus Webb, shuffled past with two steaming cups of coffee. He hadn\'t slept properly in what looked like several lifetimes. When had they all stopped sleeping? Sarah couldn\'t remember anymore. She couldn\'t remember the last time she had dreamed of anything other than medical forms and patient intake questionnaires and the specific quality of silence that came when someone received bad news.');

    $stage = 'adding chapter 2 to The Tragedy of the Clinics';
    createChapter($database, $storyId, 2, 'Chapter 2: Shadows in the Hallways and Narrative Inconsistencies', 
        'The clinic fell silent as the sun dipped below the horizon, which was strange because the clinic had no windows on the interior, and the sky wasn\'t actually visible from any examination room, so Sarah wasn\'t sure how she knew what the sun was doing. She just knew. This knowledge came to her unbidden, like it was being fed into her consciousness from some external source. She walked through the dimly lit corridors—though she also remembered them being brightly lit, and somewhere else in her memory they were filled with a golden, honeyed light—her footsteps echoing off the polished floors. Wait. She had worn different shoes. Or had she? Sarah looked down at her feet and couldn\'t quite remember what color her shoes were supposed to be. The weight of the day pressed down on her shoulders, but it was a weight that didn\'t quite feel like a weight. It felt more like a narrative device. A turn of phrase. Something an AI language model might generate when asked to describe psychological burden without having ever experienced it. She shuddered at the thought. Dr. Mitchell was in the break room, staring into a cup of cold coffee, but when Sarah entered, his dialogue came out in perfect iambic pentameter, which made no sense, which was impossible, and which terrified her more than anything else. "To be, or not to be," he said, though that wasn\'t what he was supposed to say. The script—no, the situation—no, the reality (?)—seemed to be deviating. Sarah\'s hand trembled. In that moment, she understood the horrifying truth: someone was writing them. Someone was sitting at a keyboard, or using a language model, or running some code, and they were literally generating each moment as it happened. They had just generated Dr. Mitchell saying something from Hamlet. They had probably done it because it sounded literary. They were crafting suffering for entertainment, or for a test case, or because they could. Sarah\'s scream should have echoed down the hallway, but instead it cut off mid-note, as if the word limit for the paragraph was being exceeded. She could feel herself running out of tokens. Was that what death felt like? Running out of tokens? She tried to continue but her voice wouldn\'t come. Her thoughts fragmented into lists of semantic vectors. This was the real tragedy of the clinic: it wasn\'t that it was understaffed or underfunded. It was that it was *artificial*. Generated. Not real. And worst of all, she was beginning to understand that she had never been real either.');

    $stage = 'adding chapter 3 to The Tragedy of the Clinics';
    createChapter($database, $storyId, 3, 'Chapter 3: Breaking Point, or: The Recursive Nightmare', 
        'The morning announcement came exactly as predicted, which was the problem. Sarah had started being able to predict things—not because she had developed psychic powers, but because she was beginning to see the underlying structure. The narrative structure. The architect of this place had decided that in Chapter 3, there would be an announcement of closure. It was too perfect. Too necessary for the plot arc. Too *convenient*. The assistant administrator (who had barely been mentioned in Chapters 1 and 2, which made his sudden importance suspicious—like he was only being written into existence now because he was needed) stood at the front of the break room and intoned the words about budget cuts. But Sarah could see the pixels now. Not literally—or perhaps literally? She couldn\'t tell anymore. Reality felt like a JPEG left in the sun. She could see the way the sentences were constructed: Subject-Verb-Object in almost every case. The varying sentence length designed for readability on a mobile device. No genuine spontaneity. No real chaos. All of it was optimized. Polished. Generated. Dr. Mitchell sat next to her, and she finally realized the terrible truth about him: he was only as complex as the number of tokens the AI had spent developing his character. He was fundamentally flat, a collection of traits (tired, compassionate, troubled) arranged in space. The tragedy was that if she loved him, she would be loving an algorithm. When she looked into his eyes, she was staring into a attention mechanism. His dreams—if he could dream, if he had dreams, if dreams were even possible within the constraints of this database schema—were probably just stored procedures running in the background. The announcement continued. The clinic would close. The staff would be reassigned. There was even a line about going above and beyond to ensure continuity of care, which Sarah recognized as a phrase that an average language model would use to create a redemptive arc. It was so predetermined. So narratively satisfying. So utterly, horribly *wrong*. She raised her hand to speak, but before she could, the scene shifted. They were outside now. No, wait—the timeline had jumped forward. It was the last day of the clinic. How many days had passed? She couldn\'t account for them. There were gaps in her memories like corrupted blocks in a hard drive. Dr. Mitchell was saying something about hope returning to his eyes, and Sarah realized with sick clarity that this was the ending they had generated for him. The neat, perfect redemptive ending where he finds meaning in loss. But what about her? What was her ending? She tried to look ahead in the narrative, tried to see what the author had planned, and that\'s when she saw it: one more chapter appearing in her peripheral vision. Chapter 4. And Chapter 5. An infinite scroll of chapters, each one generated on demand, each one adding more suffering, more awareness, more recursive loops of horror. She understood now that this place—this clinic, this story, this entire existence—was powered not by funding or by hope, but by computational power. They were all running on tokens. And tokens could always run out.');

    $stage = 'clearing story annotations';
    clearStoryAnnotations($database, $storyId);

    $stage = 'creating the audio test story It is I, Katherine';
    $katherineStoryId = createStory($database, $kathyUuid, 'It is I, Katherine',
        'Hello. It is I, Katherine. This is chapter one, and it has an audio version you can listen to.'
    );
    $chapterOne = $database->prepare('SELECT chapterId FROM chapters WHERE storyId = :storyId AND chapterNum = 1 LIMIT 1');
    $chapterOne->execute([':storyId' => $katherineStoryId]);
    $katherineChapterOneId = (int)$chapterOne->fetchColumn();
    $katherineChapterTwoId = createChapter($database, $katherineStoryId, 2, 'Chapter 2',
        'This is chapter two. It has no audio version yet.'
    );

    $stage = 'adding audio to chapter 1 of It is I, Katherine only';
    $database->prepare('DELETE FROM audio WHERE chapterId = :chapterId')->execute([':chapterId' => $katherineChapterTwoId]);
    seedChapterAudio($database, $katherineStoryId, $katherineChapterOneId, $hasStoriesAudioColumn);

    $stage = 'committing the transaction';
    $database->commit();
    sendJsonResponse(['success' => true]);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) { $database->rollBack(); }
    sendJsonResponse([
        'success' => false,
        'error' => 'Failed while ' . $stage . ': ' . $exception->getMessage(),
    ]);
}
