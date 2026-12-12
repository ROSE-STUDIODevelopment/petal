<?php

namespace Pterodactyl\Http\Middleware\Admin\Petal;

use Illuminate\Http\Request;

class PetalHandler
{
    public function handle(Request $request, \Closure $next): mixed
    {
        if (!$request->user() || !(bool) $request->user()->root_admin) {
            abort(403, 'Only a panel administrator can manage Petal addons.');
        }

        return $next($request);
    }
}
