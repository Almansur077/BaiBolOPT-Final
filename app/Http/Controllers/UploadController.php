<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class UploadController extends Controller
{
    public function upload(Request $request)
    {
        $request->validate([
            'file' => 'required|image|mimes:jpeg,jpg,png,gif,webp|max:5120',
        ]);

        try {
            $file = $request->file('file');
            $filename = time() . '-' . uniqid() . '.' . $file->getClientOriginalExtension();
            
            $path = $file->storeAs('uploads', $filename, 'public');
            
            $url = Storage::disk('public')->url($path);
            $fullPath = url($url);

            return response()->json([
                'url' => '/uploads/' . $filename,
                'path' => '/uploads/' . $filename,
                'fullPath' => $fullPath,
            ]);
        } catch (\Exception $e) {
            return response()->json(['error' => $e->getMessage()], 500);
        }
    }
}

