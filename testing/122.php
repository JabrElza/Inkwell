<?php

declare(strict_types=1);

require_once __DIR__ . '/TestHelper.php';
testRequireGetMethod();
testRequireDeveloperHost();
testSetJsonHeaders();

require_once __DIR__ . '/../backend/Language.php';
require_once __DIR__ . '/../backend/dbCredentials.php';

['backend' => $backend, 'testing' => $testing] = testUrls();

final class LanguageTestRunner extends TestRunner
{
    private const PASSWORD = 'TemporaryLanguageTest1';
    private ?PDO $database = null;
    private ?string $username = null;
    private ?string $email = null;
    private bool $registrationAttempted = false;

    public function withTemporaryUser(string $endpoint, ?string $acceptLanguage, callable $test): void
    {
        $this->database = getDatabaseConnection();
        $this->username = 'lang' . bin2hex(random_bytes(8));
        $this->email = $this->username . '@language-test.invalid';
        $existing = $this->database->prepare('SELECT uuid FROM users WHERE username = :username OR email = :email');
        $existing->execute([':username' => $this->username, ':email' => $this->email]);
        if ($existing->fetch() !== false) {
            throw new RuntimeException('Temporary test account already exists');
        }

        try {
            $this->registrationAttempted = true;
            $headers = $acceptLanguage === null ? [] : ['Accept-Language: ' . $acceptLanguage];
            $response = $this->request('POST', $endpoint, [
                'first_name' => 'Language',
                'last_name' => 'Test',
                'username' => $this->username,
                'email' => $this->email,
                'password' => self::PASSWORD,
                'account_type' => 'author',
            ], $headers, true);
            $this->check('POST ' . $endpoint . ' registration', 'true', $response['success'] ?? null);
            if (($response['success'] ?? null) !== 'true') {
                throw new RuntimeException('Temporary account registration failed');
            }
            $test($this);
        } finally {
            $this->removeTemporaryUser();
        }
    }

    public function initializeDrMagnus(): void
    {
        $this->database = getDatabaseConnection();
        $this->client->clearCookies();

        $raw = $this->client->request('GET', $this->testing . '119.php');
        $response = json_decode($raw, true);
        $this->check(
            'GET 119.php initialization',
            true,
            is_array($response) ? ($response['success'] ?? null) : null
        );
        if (!is_array($response) || ($response['success'] ?? null) !== true) {
            throw new RuntimeException('DrMagnus fixture initialization failed');
        }

        $users = $response['users'] ?? null;
        $user = is_array($users) && isset($users[0]) ? $users[0] : null;
        foreach ([
            'username' => 'DrMagnus',
            'email' => 'MagnusHirschfeld@necromancy.edu',
            'language' => 'de-DE',
        ] as $field => $expected) {
            $this->check(
                'Initialized DrMagnus ' . $field,
                $expected,
                is_array($user) ? ($user[$field] ?? null) : null
            );
        }
    }

    public function request(
        string $method,
        string $endpoint,
        array $form = [],
        array $headers = [],
        bool $multipart = false
    ): array
    {
        $raw = $this->client->request($method, $this->backend . $endpoint, $form, null, $headers, $multipart);
        $json = json_decode($raw, true);
        if (is_array($json)) {
            return $json;
        }

        $fields = [];
        foreach (preg_split('/\R/', $raw) as $line) {
            $pair = explode(':', $line, 2);
            if (count($pair) === 2) {
                $fields[trim($pair[0])] = trim(trim($pair[1]), '"');
            }
        }
        return $fields;
    }

    public function expectLanguage(string $expected): void
    {
        $response = $this->request('GET', 'Session.php');
        $this->check('GET Session.php success', 'true', $response['success'] ?? null);
        $this->check('GET Session.php guest', 'false', $response['guest'] ?? null);
        $this->check('GET Session.php username', $this->username, $response['username'] ?? null);
        $this->check('GET Session.php language', $expected, $response['language'] ?? null);
        $query = $this->database->prepare('SELECT language FROM users WHERE username = :username AND email = :email');
        $query->execute([':username' => $this->username, ':email' => $this->email]);
        $this->check('Stored language', $expected, $query->fetchColumn());
    }

    public function expectDrMagnusLanguage(string $expected): void
    {
        $response = $this->request('GET', 'Session.php');
        $this->check('GET Session.php success', 'true', $response['success'] ?? null);
        $this->check('GET Session.php guest', 'false', $response['guest'] ?? null);
        $this->check('GET Session.php username', 'DrMagnus', $response['username'] ?? null);
        $this->check('GET Session.php language', $expected, $response['language'] ?? null);

        $query = $this->database->prepare(
            'SELECT language FROM users WHERE username = :username AND email = :email'
        );
        $query->execute([
            ':username' => 'DrMagnus',
            ':email' => 'MagnusHirschfeld@necromancy.edu',
        ]);
        $this->check('Stored DrMagnus language', $expected, $query->fetchColumn());
    }

    public function signInAgain(): void
    {
        $this->client->clearCookies();
        $response = $this->request(
            'POST',
            'SignIn.php',
            ['email' => $this->email, 'password' => self::PASSWORD],
            [],
            true
        );
        $this->check('POST SignIn.php login', 'true', $response['success'] ?? null);
    }

    public function setStoredLanguage(string $language): void
    {
        $query = $this->database->prepare(
            'UPDATE users SET language = :language WHERE username = :username AND email = :email'
        );
        $query->execute([':language' => $language, ':username' => $this->username, ':email' => $this->email]);
        $this->check('Set temporary account language', 1, $query->rowCount());
    }

    private function removeTemporaryUser(): void
    {
        if (!$this->registrationAttempted) {
            return;
        }
        $this->database->beginTransaction();
        try {
            $query = $this->database->prepare('SELECT uuid FROM users WHERE username = :username AND email = :email');
            $query->execute([':username' => $this->username, ':email' => $this->email]);
            $uuid = $query->fetchColumn();
            if ($uuid !== false) {
                $this->database->prepare('DELETE FROM sessions WHERE uuid = :uuid')->execute([':uuid' => $uuid]);
                $this->database->prepare(
                    'DELETE FROM users WHERE uuid = :uuid AND username = :username AND email = :email'
                )->execute([':uuid' => $uuid, ':username' => $this->username, ':email' => $this->email]);
            }
            $this->database->commit();
        } catch (Throwable $exception) {
            $this->database->rollBack();
            throw $exception;
        }
    }
}

$client = new TestClient();
$results = [];

$results[] = runTest('Accept-Language resolution', static function (TestRunner $test): void {
    foreach ([
        '' => 'en-US',
        'de' => 'de-DE',
        'fr-CA, en;q=0.5' => 'fr-FR',
        'pt-PT, pt;q=0.8' => 'pt-PT',
        'en-US;q=0.4, en-GB;q=0.9' => 'en-GB',
        'fr ; Q=0.8, de;q=0.7' => 'fr-FR',
        'fr;q=0.9junk, de;q=0.7' => 'de-DE',
        'fr;q=1.1, de;q=0.7' => 'de-DE',
        'fr;q=0.8;q=0, de;q=0.7' => 'de-DE',
        'fr;q=0, *;q=1' => 'en-US',
        'constructor' => 'en-US',
    ] as $header => $expected) {
        $test->check('Resolve Accept-Language: ' . $header, $expected, resolveAcceptedLanguage($header));
    }
}, new TestRunner($client, $backend, $testing), $client);

foreach ([
    ['SignIn.php', 'de-DE', 'de-DE'],
    ['SignIn.php', 'de', 'de-DE'],
    ['SignIn.php', null, 'en-US'],
    ['SignUp.php', 'pt-PT, en;q=0.5', 'pt-PT'],
] as [$endpoint, $header, $expected]) {
    $results[] = runTest(
        'Registration language: ' . $endpoint . ' ' . ($header ?? '(absent)'),
        static function (LanguageTestRunner $test) use ($endpoint, $header, $expected): void {
            $test->withTemporaryUser($endpoint, $header, static function (LanguageTestRunner $test) use ($expected): void {
                $test->expectLanguage($expected);
                $test->signInAgain();
                $test->expectLanguage($expected);
            });
        },
        new LanguageTestRunner($client, $backend, $testing),
        $client
    );
}

$results[] = runTest('Session returns a stored legacy language after sign-in', static function (LanguageTestRunner $test): void {
    $test->withTemporaryUser('SignIn.php', 'de-DE', static function (LanguageTestRunner $test): void {
        $test->setStoredLanguage('de');
        $test->signInAgain();
        $test->expectLanguage('de');
    });
}, new LanguageTestRunner($client, $backend, $testing), $client);

$results[] = runTest('Signed-in user changes language to fr-FR', static function (LanguageTestRunner $test): void {
    $test->withTemporaryUser('SignIn.php', 'de-DE', static function (LanguageTestRunner $test): void {
        $test->signInAgain();
        $response = $test->request('POST', 'SetLanguage.php', ['language' => 'fr-FR'], [], true);
        $test->check('POST SetLanguage.php success', 'true', $response['success'] ?? null);
        $test->expectLanguage('fr-FR');
    });
}, new LanguageTestRunner($client, $backend, $testing), $client);

$results[] = runTest('DrMagnus fixture, sign-in, and language change', static function (LanguageTestRunner $test): void {
    $test->initializeDrMagnus();

    $login = $test->request('POST', 'SignIn.php', [
        'email' => 'MagnusHirschfeld@necromancy.edu',
        'password' => 'RisenFromSlumber',
    ], [], true);
    $test->check('POST SignIn.php DrMagnus login', 'true', $login['success'] ?? null);
    $test->expectDrMagnusLanguage('de-DE');

    $response = $test->request(
        'POST',
        'SetLanguage.php',
        ['language' => 'fr-FR'],
        [],
        true
    );
    $test->check('POST SetLanguage.php DrMagnus success', 'true', $response['success'] ?? null);
    $test->check('POST SetLanguage.php DrMagnus language', 'fr-FR', $response['language'] ?? null);
    $test->expectDrMagnusLanguage('fr-FR');
}, new LanguageTestRunner($client, $backend, $testing), $client);

$results[] = runTest('Save, reject and retain language preferences', static function (LanguageTestRunner $test): void {
    $test->withTemporaryUser('SignUp.php', 'de', static function (LanguageTestRunner $test): void {
        foreach (SUPPORTED_LANGUAGES as $language) {
            $response = $test->request('POST', 'SetLanguage.php', ['language' => $language]);
            $test->check('POST SetLanguage.php success: ' . $language, 'true', $response['success'] ?? null);
            $test->check('POST SetLanguage.php language: ' . $language, $language, $response['language'] ?? null);
            $test->expectLanguage($language);
        }
        $test->signInAgain();
        $test->expectLanguage('pt-PT');

        $invalid = $test->request('POST', 'SetLanguage.php', ['language' => 'invalid']);
        $test->check('Unsupported language reports failure', 'false', $invalid['success'] ?? null);
        $test->check('Reject unsupported language', 'Unsupported language', $invalid['error'] ?? null);
        $forged = $test->request('POST', 'SetLanguage.php', ['language' => 'fr-FR'], ['X-CSRF-Token: invalid']);
        $test->check('Invalid CSRF token reports failure', false, $forged['success'] ?? null);
        $test->check('Reject invalid CSRF token', 'Invalid CSRF token', $forged['error'] ?? null);
        $missing = $test->request('POST', 'SetLanguage.php', ['language' => 'fr-FR'], ['X-CSRF-Token:']);
        $test->check('Reject missing CSRF token', 'Invalid CSRF token', $missing['error'] ?? null);
        $test->expectLanguage('pt-PT');
    });
}, new LanguageTestRunner($client, $backend, $testing), $client);

$results[] = runTest('Language endpoint rejects invalid access', static function (LanguageTestRunner $test): void {
    $wrongMethod = $test->request('GET', 'SetLanguage.php');
    $test->check('Reject GET', 'Request method must be POST', $wrongMethod['error'] ?? null);
    $guest = $test->request('POST', 'SetLanguage.php', ['language' => 'fr-FR']);
    $test->check('Reject guest update', 'Not signed in', $guest['error'] ?? null);
}, new LanguageTestRunner($client, $backend, $testing), $client);

$results[] = runTest('Translation catalogs and bylines', static function (TestRunner $test): void {
    $catalogDirectory = __DIR__ . '/../react-app/src/locales/';
    foreach (SUPPORTED_LANGUAGES as $locale) {
        $filePath = $catalogDirectory . $locale . '.json';
        $contents = file_get_contents($filePath);
        if ($contents === false) {
            throw new RuntimeException('Unable to read catalog file: ' . $filePath);
        }
        $catalog = json_decode($contents, true, 512, JSON_THROW_ON_ERROR);
        $byline = $catalog['collaboratingStories']['by'] ?? null;
        $test->check($locale . ' byline ends in whitespace', true, is_string($byline) && preg_match('/\s$/u', $byline) === 1);
    }
}, new TestRunner($client, $backend, $testing), $client);

testSendResults($results);
