<?php

use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

// Suppress deprecated warnings in browser (they still appear in logs)
// This is needed because Laravel vendor files use deprecated PDO constants in PHP 8.5+
if (php_sapi_name() !== 'cli') {
    ini_set('display_errors', '1');
    ini_set('display_startup_errors', '1');
    // E_STRICT was removed in PHP 8.4+, so we only suppress E_DEPRECATED
    error_reporting(E_ALL & ~E_DEPRECATED);
}

require __DIR__.'/../vendor/autoload.php';

$app = require_once __DIR__.'/../bootstrap/app.php';

$kernel = $app->make(Illuminate\Contracts\Http\Kernel::class);

$response = $kernel->handle(
    $request = Request::capture()
)->send();

$kernel->terminate($request, $response);

