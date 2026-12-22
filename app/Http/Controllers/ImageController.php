<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Intervention\Image\ImageManager;
use Intervention\Image\Drivers\Gd\Driver;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ImageController extends Controller
{
    /**
     * Отдаёт изображение с ресайзом и сжатием (кэш на диске).
     * GET /api/image?path=uploads/filename.webp&w=600&q=80
     */
    public function resize(Request $request)
    {
        $path = $request->query('path');
        $width = (int) $request->query('w', 800);
        $quality = (int) $request->query('q', 80);

        if (empty($path) || !is_string($path)) {
            return response()->json(['error' => 'path is required'], 400);
        }

        $path = trim($path);
        if (str_starts_with($path, '/')) {
            $path = ltrim($path, '/');
        }
        if (!str_starts_with($path, 'uploads/') || str_contains($path, '..')) {
            return response()->json(['error' => 'Invalid path'], 400);
        }

        $width = max(80, min(1600, $width));
        $quality = max(50, min(100, $quality));

        $publicRoot = storage_path('app/public');
        $fullPath = $publicRoot . '/' . $path;

        if (!File::isFile($fullPath)) {
            return response()->json(['error' => 'File not found'], 404);
        }

        $cacheDir = $publicRoot . '/uploads/cache';
        if (!File::isDirectory($cacheDir)) {
            File::makeDirectory($cacheDir, 0755, true);
        }

        $basename = pathinfo($path, PATHINFO_FILENAME);
        $ext = pathinfo($path, PATHINFO_EXTENSION);
        $cacheFilename = $width . 'w_' . $quality . 'q_' . md5($path) . '.webp';
        $cachePath = $cacheDir . '/' . $cacheFilename;

        if (File::isFile($cachePath)) {
            return $this->sendImageResponse($cachePath, 'image/webp');
        }

        try {
            $manager = new ImageManager(new Driver());
            $image = $manager->read($fullPath);
            $image->scale(width: $width);
            $encoded = $image->toWebp($quality);
            $encoded->save($cachePath);
            return $this->sendImageResponse($cachePath, 'image/webp');
        } catch (\Throwable $e) {
            return response()->json(['error' => 'Image processing failed', 'message' => $e->getMessage()], 500);
        }
    }

    private function sendImageResponse(string $filePath, string $mime): StreamedResponse
    {
        return response()->stream(function () use ($filePath) {
            $stream = fopen($filePath, 'r');
            if ($stream) {
                fpassthru($stream);
                fclose($stream);
            }
        }, 200, [
            'Content-Type' => $mime,
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
    }
}
