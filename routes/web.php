<?php

use Illuminate\Support\Facades\Route;

// Health check endpoint
Route::get('/health', function () {
    return response()->json([
        'status' => 'ok',
        'timestamp' => now()->toIso8601String()
    ]);
});

// Serve React frontend for all non-API routes
// IMPORTANT: This route must come AFTER all other routes
// Exclude api, health, assets, storage, uploads, and any files with extensions
Route::get('/{any}', function () {
    // Don't serve index.html for API routes or file requests
    $request = request();
    $path = $request->path();
    
    // If it's an API route, let Laravel handle it (shouldn't reach here)
    if (str_starts_with($path, 'api/')) {
        abort(404);
    }
    
    // If it has a file extension, don't serve index.html
    if (preg_match('/\.[a-zA-Z0-9]+$/', $path)) {
        abort(404);
    }
    
    $indexPath = public_path('index.html');
    
    if (file_exists($indexPath)) {
        return response()->file($indexPath, [
            'Content-Type' => 'text/html',
        ]);
    }
    
    // Fallback if index.html doesn't exist
    return response()->json([
        'message' => 'Frontend not found. Please build the frontend with: npm run build',
        'status' => 'error'
    ], 404);
})->where('any', '^(?!api|health|assets|storage|uploads).*$');

