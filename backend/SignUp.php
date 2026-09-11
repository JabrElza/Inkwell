<?php

// Database configuration.
// Replace these with the correct values on Aptitude.
// Ideally move these into a separate config file that is NOT committed to Git.
require_once "dbCredentials.php";

$conn = new mysqli(
    $dbHost,
    $dbUser,
    $dbPass,
    $dbName
);


if ($conn->connect_error) {
    echo "success : false";
    exit;
}

// Make sure both form-data fields were provided.
if (!isset($_POST["email"]) || !isset($_POST["password"])) {
    echo "success : false";
    $conn->close();
    exit;
}

$email = trim($_POST["email"]);
$password = $_POST["password"];

// Reject empty values.
if ($email === "" || $password === "") {
    echo "success : false";
    $conn->close();
    exit;
}

// Reject invalid email addresses.
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    echo "success : false";
    $conn->close();
    exit;
}

// Username is everything before the @ sign.
$username = explode("@", $email)[0];

// Generate a UUID v4.
function generateUUID()
{
    $data = random_bytes(16);

    // Set version to 4.
    $data[6] = chr((ord($data[6]) & 0x0f) | 0x40);

    // Set variant bits.
    $data[8] = chr((ord($data[8]) & 0x3f) | 0x80);

    return vsprintf(
        "%s%s-%s-%s-%s-%s%s%s",
        str_split(bin2hex($data), 4)
    );
}

$uuid = generateUUID();

// Hash the password before storing it.
$hashedPassword = password_hash($password, PASSWORD_DEFAULT);

// Use a prepared statement so user input is not inserted directly into SQL.
$stmt = $conn->prepare(
    "INSERT INTO users (uuid, email, username, password)
     VALUES (?, ?, ?, ?)"
);

if ($stmt === false) {
    echo "success : false";
    $conn->close();
    exit;
}

$stmt->bind_param(
    "ssss",
    $uuid,
    $email,
    $username,
    $hashedPassword
);

try {
    if ($stmt->execute()) {
        echo "success : true";
    } else {
        echo "success : false";
    }
} catch (mysqli_sql_exception $e) {
    echo "success : false";
}

$stmt->close();
$conn->close();

?>