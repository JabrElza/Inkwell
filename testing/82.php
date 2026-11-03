<?php

declare(strict_types=1);

require_once __DIR__ . '/TestHelper.php';
testRequireGetMethod();
testRequireDeveloperHost();
testSetJsonHeaders();

$backend = testUrls()['backend'];

const KATHY_EMAIL = 'katherine@oortcloud.com';
const KATHY_PASSWORD = 'mechalily';
const NICHOLE_EMAIL = 'mail@mail.uk';
const NICHOLE_PASSWORD = 'password';

$client = new TestClient();
$results = [];

$results[] = runTest('Test 1: Kathy follows Nichole but not vice versa', static function (TestRunner $t): void {
    $t->login(KATHY_EMAIL, KATHY_PASSWORD);
    $t->expect('GET', 'Follow.php?target_username=Nichole', ['success' => true, 'following' => true]);
    $t->expect('GET', 'Follow.php?followers_of=Kathy', ['success' => true, 'followers_of' => []]);
    $t->expect('GET', 'Follow.php?followed_by=Kathy', ['success' => true, 'followed_by' => ['Nichole']]);
    $t->logout();
    $t->login(NICHOLE_EMAIL, NICHOLE_PASSWORD);
    $t->expect('GET', 'Follow.php?target_username=Kathy', ['success' => true, 'following' => false]);
    $t->expect('GET', 'Follow.php?followers_of=Nichole', ['success' => true, 'followers_of' => ['Kathy']]);
    $t->expect('GET', 'Follow.php?followed_by=Nichole', ['success' => true, 'followed_by' => []]);
}, new TestRunner($client, $backend), $client);

$results[] = runTest('Test 2: Following and unfollowing happy path', static function (TestRunner $t): void {
    $t->login(NICHOLE_EMAIL, NICHOLE_PASSWORD);
    $t->expect('GET', 'Follow.php?target_username=Kathy', ['success' => true, 'following' => false]);
    $t->expect('POST', 'Follow.php?target_username=Kathy&action=follow', ['success' => true, 'following' => true]);
    $t->expect('GET', 'Follow.php?target_username=Kathy', ['success' => true, 'following' => true]);
    $t->expect('POST', 'Follow.php?target_username=Kathy&action=unfollow', ['success' => true, 'following' => false]);
    $t->expect('GET', 'Follow.php?target_username=Kathy', ['success' => true, 'following' => false]);
}, new TestRunner($client, $backend), $client);

$results[] = runTest('Test 3: Story retrieval happy path', static function (TestRunner $t): void {
    $t->login(KATHY_EMAIL, KATHY_PASSWORD);
    $t->expect('GET', 'Follow.php?follow_feed=Kathy', ['success' => true, 'follow_feed' => ['The Tragedy of the Clinics']]);
    $t->expect('POST', 'Follow.php?target_username=Nichole&action=unfollow', ['success' => true, 'following' => false]);
    $t->expect('GET', 'Follow.php?follow_feed=Kathy', ['success' => true, 'follow_feed' => []]);
    $t->expect('POST', 'Follow.php?target_username=Nichole&action=follow', ['success' => true, 'following' => true]);
    $t->expect('GET', 'Follow.php?follow_feed=Kathy', ['success' => true, 'follow_feed' => ['The Tragedy of the Clinics']]);
}, new TestRunner($client, $backend), $client);

$results[] = runTest('Test 4: Invalid endpoint accesses', static function (TestRunner $t): void {
    $t->login(NICHOLE_EMAIL, NICHOLE_PASSWORD);
    $t->expect('POST', 'Follow.php', ['success' => false, 'error' => 'Undefined query']);
    $t->expect('GET', 'Follow.php?target_relationship=Mutual', ['success' => false, 'error' => 'Undefined query']);
    $t->expect('GET', 'Follow.php?target_username=UNDEFIENDUNDEFNIEJFNIJAEIENIAENFJI2938293483095um3vrohv3w9rhi4', ['success' => false, 'error' => 'Cannot retrieve username']);
    $t->expect('GET', 'Follow.php?followed_by=iufhiwe7rywinvr7vywneurfy47ry4ivurwvw4rv4', ['success' => false, 'error' => 'Cannot retrieve username']);
    $t->expect('GET', 'Follow.php?followed_by=w00w00ww0ww010291209', ['success' => false, 'error' => 'Cannot retrieve username']);
}, new TestRunner($client, $backend), $client);

$results[] = runTest('Test 5: Invalid actions', static function (TestRunner $t): void {
    $t->login(NICHOLE_EMAIL, NICHOLE_PASSWORD);
    $t->expect('POST', 'Follow.php?target_username=Kathy&action=castigate', ['success' => false, 'error' => 'Undefined action']);
    $t->expect('POST', 'Follow.php?target_username=Nichole&action=follow', ['success' => false, 'error' => 'Cannot follow yourself']);
    $t->expect('POST', 'Follow.php?target_username=Nichole&action=unfollow', ['success' => false, 'error' => 'Cannot follow yourself']);
    $t->expect('POST', 'Follow.php?target_username=Kathy&action=unfollow', ['success' => false, 'error' => 'Not following this user']);
    $t->expect('POST', 'Follow.php?target_username=Kathy&action=follow', ['success' => true, 'following' => true]);
    $t->expect('POST', 'Follow.php?target_username=Kathy&action=follow', ['success' => false, 'error' => 'Already following this user']);
    $t->expect('POST', 'Follow.php?target_username=Kathy&action=unfollow', ['success' => true, 'following' => false]);
}, new TestRunner($client, $backend), $client);

$results[] = runTest('Test 6: Unauthorized accesses', static function (TestRunner $t): void {
    $t->expect('GET', 'Follow.php?target_username=Kathy', ['success' => false, 'error' => 'Not logged in']);
    $t->login(NICHOLE_EMAIL, NICHOLE_PASSWORD);
    $t->expect('GET', 'Follow.php?followed_by=Kathy', ['success' => false, 'error' => 'Cannot access data for other users']);
    $t->expect('GET', 'Follow.php?followers_of=Kathy', ['success' => false, 'error' => 'Cannot access data for other users']);
    $t->expect('GET', 'Follow.php?follow_feed=Kathy', ['success' => false, 'error' => 'Cannot access data for other users']);
}, new TestRunner($client, $backend), $client);

testSendResults($results);
