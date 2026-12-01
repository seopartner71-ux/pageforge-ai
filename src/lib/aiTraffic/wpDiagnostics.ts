// Local-only diagnostics: never sent through the telemetry ingest endpoint.
export function generateWpDiagnosticsPhp(): string {
  return `
define('AITM_DIAG_WINDOW', 900);
define('AITM_DIAG_RETENTION', 3600);
define('AITM_DIAG_MAX_ROWS', 100);

function aitm_diagnostic_capture($uri, $ua, $status) {
    $state = get_transient('aitm_diagnostic');
    $now = time();
    if (!is_array($state) || $now >= $state['until'] || count($state['rows']) >= AITM_DIAG_MAX_ROWS) return;
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if (!in_array($method, ['GET', 'HEAD'], true) || is_user_logged_in()) return;
    $path = parse_url($uri, PHP_URL_PATH) ?: '/';
    if (preg_match('~/(wp-admin|wp-login\\.php|wp-json|wp-cron\\.php|xmlrpc\\.php|my-account|checkout|cart)(/|$|\\?)~i', $path)) return;
    // Do not retain query strings, IPs, e-mail addresses or authentication headers.
    $clean = function ($value, $limit) {
        $value = sanitize_text_field($value);
        $value = preg_replace('~[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}~i', '[redacted]', $value);
        $value = preg_replace('~\\b(?:[0-9]{1,3}\\.){3}[0-9]{1,3}\\b~', '[redacted]', $value);
        $value = preg_replace_callback('~(?<![a-z0-9])(?:[a-f0-9]*:){2,}[a-f0-9:.]*(?![a-z0-9])~i', function ($match) {
            return filter_var($match[0], FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) ? '[redacted]' : $match[0];
        }, $value);
        $value = preg_replace('~(?:bearer|token|api[_-]?key|secret|password)\\s*[:= ]\\s*[^\\s;]+~i', '[redacted]', $value);
        return substr($value, 0, $limit);
    };
    $state['rows'][] = [
        'occurred_at' => gmdate('c', $now),
        'url_path' => $clean($path, 300),
        'http_status' => (int) $status,
        'request_method' => $method,
        'user_agent' => $clean($ua, 256),
    ];
    set_transient('aitm_diagnostic', $state, max(1, $state['expires'] - $now));
}

function aitm_diagnostic_csv_cell($value) {
    $value = (string) $value;
    return preg_match('/^[=+@\\-\\t\\r\\n]/', $value) ? "'" . $value : $value;
}

add_action('admin_post_aitm_diagnostic_download', function () {
    if (!current_user_can('manage_options')) wp_die('Нет доступа', '', ['response' => 403]);
    check_admin_referer('aitm_diagnostic_download');
    $state = get_transient('aitm_diagnostic');
    nocache_headers();
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="ai-traffic-diagnostic.csv"');
    $stream = fopen('php://output', 'w');
    fputcsv($stream, ['occurred_at_utc', 'url_path', 'http_status', 'request_method', 'user_agent']);
    foreach (is_array($state) ? $state['rows'] : [] as $row) {
        fputcsv($stream, array_map('aitm_diagnostic_csv_cell', array_values($row)));
    }
    fclose($stream);
    exit;
});

function aitm_render_diagnostics() {
    $state = get_transient('aitm_diagnostic');
    $active = is_array($state) && time() < $state['until'];
    $rows = is_array($state) ? $state['rows'] : [];
    echo '<h2>Временный журнал запросов</h2>';
    echo '<p>Только публичные GET/HEAD-запросы, дошедшие до WordPress: 15 минут, максимум 100 записей. Журнал удаляется через час после запуска; IP, параметры ссылок, cookies и ключи не записываются. Записи не отправляются в сервис и не считаются ИИ-визитами. Кэш и блокировки до WordPress не видны; совпадение времени не доказывает принадлежность Grok.</p>';
    echo '<p><strong>' . ($active ? 'Сбор включён до ' . esc_html(gmdate('H:i:s', $state['until'])) . ' UTC' : 'Сбор выключен') . '</strong> · Записей: ' . count($rows) . '</p>';
    foreach (['diagnostic_start' => 'Включить на 15 минут', 'diagnostic_stop' => 'Остановить', 'diagnostic_clear' => 'Удалить журнал'] as $action => $label) {
        echo '<form method="post" style="display:inline-block;margin-right:8px;">';
        wp_nonce_field('aitm_save_settings');
        echo '<input type="hidden" name="aitm_action" value="' . esc_attr($action) . '" />';
        submit_button($label, 'secondary', 'submit', false);
        echo '</form>';
    }
    if ($rows) {
        $url = wp_nonce_url(admin_url('admin-post.php?action=aitm_diagnostic_download'), 'aitm_diagnostic_download');
        echo '<p><a class="button" href="' . esc_url($url) . '">Скачать журнал CSV</a></p>';
        echo '<div style="overflow-x:auto"><table class="widefat striped"><thead><tr><th>Время UTC</th><th>Страница</th><th>HTTP</th><th>Метод</th><th>User-Agent (не подтверждает бота)</th></tr></thead><tbody>';
        foreach (array_reverse($rows) as $row) {
            echo '<tr>';
            foreach ($row as $value) echo '<td>' . esc_html((string) $value) . '</td>';
            echo '</tr>';
        }
        echo '</tbody></table></div>';
    }
}
`;
}