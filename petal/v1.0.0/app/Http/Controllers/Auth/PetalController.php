<?php

namespace Pterodactyl\Http\Controllers\Auth;

class PetalController extends AbstractLoginController
{
    public function index(): object
    {
        return response()->json([
            'status' => 'Available',
        ]);
    }
}