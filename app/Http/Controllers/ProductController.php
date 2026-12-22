<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ProductController extends Controller
{
    /**
     * GET /api/products/{id}/detail
     * Returns variants, images, category, brand for the product in one response.
     * Public route; response is cacheable (Cache-Control: public, max-age=60).
     */
    public function detail(Request $request, string $id)
    {
        $product = DB::table('products')->where('id', $id)->first();
        if (!$product) {
            return response()->json(['error' => 'Product not found'], 404);
        }

        $variants = DB::table('product_variants')
            ->where('product_id', $id)
            ->orderBy('sort_order')
            ->get();

        $imagesColumns = ['id', 'product_id', 'image_url', 'sort_order'];
        if (Schema::hasColumn('product_images', 'is_primary')) {
            $imagesColumns[] = 'is_primary';
        }
        $images = DB::table('product_images')
            ->where('product_id', $id)
            ->orderBy('sort_order')
            ->select($imagesColumns)
            ->get();

        $category = null;
        if (!empty($product->category_id)) {
            $category = DB::table('categories')->where('id', $product->category_id)->first();
        }

        $brand = null;
        if (!empty($product->brand_id)) {
            $brand = DB::table('brands')->where('id', $product->brand_id)->first();
        }

        $payload = [
            'variants' => $variants,
            'images' => $images,
            'category' => $category,
            'brand' => $brand,
        ];

        return response()
            ->json($payload, 200, ['Cache-Control' => 'public, max-age=60'], JSON_UNESCAPED_UNICODE);
    }
}
