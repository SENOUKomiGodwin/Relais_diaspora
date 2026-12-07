<?php

namespace App\Http\Resources;

use App\Models\RequestItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Ligne d'article d'une demande de course. */
class RequestItemResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var RequestItem $item */
        $item = $this->resource;

        return [
            'id' => $item->id,
            'label' => $item->label,
            'quantity' => $item->quantity,
            'unit_price_max_xof' => $item->unit_price_max_xof,
        ];
    }
}
