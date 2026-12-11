<?php

namespace Pterodactyl\Http\Middleware\Admin\Petal;

use Illuminate\Http\Request;

class PetalHandler
{
    public function handle(Request $request, \Closure $next): mixed
    {
        return $next($request);
    }
}
