<?php
// Exercises the generated PHP using minimal WordPress primitives, not mock telemetry.
$state = false;
$hooks = [];
function add_action($name, $handler) { global $hooks; $hooks[$name] = $handler; }
function get_transient($key) { global $state; return $state; }
function set_transient($key, $value, $ttl) { global $state; $state = $value; }
function sanitize_text_field($value) { return trim(strip_tags($value)); }
function is_user_logged_in() { return false; }
function check_value($condition, $name) {
    if (!$condition) throw new Exception($name);
}
require $argv[1];
$_SERVER['REQUEST_METHOD'] = 'GET';
check_value(AITM_DIAG_WINDOW === 900, '15 minute capture window');
check_value(AITM_DIAG_RETENTION === 3600, 'one hour retention');
check_value(AITM_DIAG_MAX_ROWS === 100, '100 record cap');
aitm_diagnostic_capture('/', 'Mozilla/5.0', 200);
check_value($state === false, 'disabled by default');
$state = ['until' => time() + 900, 'expires' => time() + 3600, 'rows' => []];
aitm_diagnostic_capture('/test?token=secret', 'Browser 192.0.2.1 test@example.com token=secret', 404);
check_value(count($state['rows']) === 1, 'captures unclassified public request');
check_value($state['rows'][0]['url_path'] === '/test', 'no query string');
check_value($state['rows'][0]['http_status'] === 404, 'preserves observed status');
check_value(array_keys($state['rows'][0]) === ['occurred_at', 'url_path', 'http_status', 'request_method', 'user_agent'], 'no IP/cookies/headers/referrer or AI attribution');
check_value(!str_contains($state['rows'][0]['user_agent'], '192.0.2.1'), 'redacts IP');
check_value(!str_contains($state['rows'][0]['user_agent'], 'example.com'), 'redacts email');
check_value(!str_contains($state['rows'][0]['user_agent'], 'secret'), 'redacts token');
aitm_diagnostic_capture('/test', 'Browser ::1 2001:db8::42', 200);
check_value(!str_contains($state['rows'][1]['user_agent'], '::1') && !str_contains($state['rows'][1]['user_agent'], '2001:db8'), 'redacts IPv6 including loopback');
$state['rows'] = [$state['rows'][0]];
aitm_diagnostic_capture('/wp-login.php', 'Browser', 200);
check_value(count($state['rows']) === 1, 'ignores login page');
$_SERVER['REQUEST_METHOD'] = 'POST';
aitm_diagnostic_capture('/test', 'Browser', 200);
check_value(count($state['rows']) === 1, 'ignores POST');
$_SERVER['REQUEST_METHOD'] = 'GET';
for ($i = 0; $i < 105; $i++) aitm_diagnostic_capture('/test', 'Browser', 200);
check_value(count($state['rows']) === 100, 'enforces record cap');
$state['rows'] = [];
$state['until'] = time() - 1;
aitm_diagnostic_capture('/test', 'Browser', 200);
check_value(count($state['rows']) === 0, 'automatically stops');
check_value(aitm_diagnostic_csv_cell('=1+1') === "'=1+1", 'prevents CSV formula injection');
check_value(aitm_diagnostic_csv_cell('/test') === '/test', 'preserves normal CSV fields');
echo "WordPress diagnostics rules passed\n";