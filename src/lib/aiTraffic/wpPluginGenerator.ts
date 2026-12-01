import { buildZipArchive } from './zipBuilder';
import { generateWpDiagnosticsPhp } from './wpDiagnostics';

export interface WpPluginConfig {
  ingestUrl: string;
  domain: string;
  publicToken: string;
}

function escapePhpSingle(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function generateJsReferralSnippet(ingestUrl: string, publicToken: string): string {
  return `<script>
(function(){
  try {
    var ref = document.referrer || '';
    var qs = new URLSearchParams(window.location.search);
    var utm = (qs.get('utm_source') || '').toLowerCase();
    var isAi = /(chatgpt\\.com|chat\\.openai\\.com|perplexity\\.ai|claude\\.ai|gemini\\.google\\.com|copilot\\.microsoft\\.com|deepseek\\.com|grok\\.com|(?:^|\\.|\\/)x\\.ai(?:\\/|$)|you\\.com|alice\\.yandex\\.ru)/i.test(ref)
      || /(chatgpt|openai|perplexity|claude|gemini|copilot|deepseek|grok|alice|neuro)/i.test(utm);
    if (!isAi) return;
    var key = 'aitm_sent_' + window.location.pathname;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    var payload = JSON.stringify({
      mode: 'js_beacon',
      public_token: ${JSON.stringify(publicToken)},
      event_id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(36).slice(2)),
      occurred_at: new Date().toISOString(),
      url_path: window.location.pathname,
      referrer: ref,
      utm_source: qs.get('utm_source') || null,
      utm_medium: qs.get('utm_medium') || null,
      utm_campaign: qs.get('utm_campaign') || null
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon(${JSON.stringify(ingestUrl)}, new Blob([payload], { type: 'text/plain' }));
    } else {
      fetch(${JSON.stringify(ingestUrl)}, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'text/plain' }, body: payload, keepalive: true });
    }
  } catch(e) {}
})();
</script>`;
}

export function generateWpPluginPhp(cfg: WpPluginConfig): string {
  const defaultEndpoint = escapePhpSingle(cfg.ingestUrl);
  const defaultPublic = escapePhpSingle(cfg.publicToken);

  return `<?php
/**
 * Plugin Name: AI Traffic Monitor (WordPress Pilot)
 * Description: Локальная очередь и пакетная отправка обращений AI-ботов и AI-переходов с HMAC-подписью.
 * Version: 1.0.2
 * Author: Системное SEO
 * Requires PHP: 7.4
 */

if (!defined('ABSPATH')) {
    exit;
}

define('AITM_VERSION', '1.0.2');
define('AITM_OPTION_KEY', 'aitm_pilot_settings');
define('AITM_MAX_QUEUE_ROWS', 2000);
define('AITM_BATCH_SIZE', 100);

${generateWpDiagnosticsPhp()}

function aitm_table_name() {
    global $wpdb;
    return $wpdb->prefix . 'aitm_queue';
}

register_activation_hook(__FILE__, function () {
    global $wpdb;
    $table = aitm_table_name();
    $charset = $wpdb->get_charset_collate();
    $sql = "CREATE TABLE {$table} (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        event_id VARCHAR(120) NOT NULL,
        payload LONGTEXT NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uniq_event_id (event_id)
    ) {$charset};";
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
    dbDelta($sql);

    if (!get_option(AITM_OPTION_KEY)) {
        add_option(AITM_OPTION_KEY, [
            'ingest_url' => '${defaultEndpoint}',
            'api_key' => '',
            'signing_secret' => '',
            'public_token' => '${defaultPublic}',
            'enable_js' => 1,
            'last_sync_at' => '',
            'last_sync_status' => '',
        ]);
    }
    if (!wp_next_scheduled('aitm_flush_queue_event')) {
        wp_schedule_event(time() + 120, 'aitm_five_minutes', 'aitm_flush_queue_event');
    }
});

register_deactivation_hook(__FILE__, function () {
    wp_clear_scheduled_hook('aitm_flush_queue_event');
});

add_filter('cron_schedules', function ($schedules) {
    $schedules['aitm_five_minutes'] = [
        'interval' => 300,
        'display' => 'Каждые 5 минут (AI Traffic Monitor)',
    ];
    return $schedules;
});

function aitm_get_settings() {
    $defaults = [
        'ingest_url' => '${defaultEndpoint}',
        'api_key' => '',
        'signing_secret' => '',
        'public_token' => '${defaultPublic}',
        'enable_js' => 1,
        'last_sync_at' => '',
        'last_sync_status' => '',
    ];
    $saved = get_option(AITM_OPTION_KEY, []);
    return is_array($saved) ? array_merge($defaults, $saved) : $defaults;
}

function aitm_is_relevant_request($ua, $referer, $utm_source) {
    $bot_regex = '/(GPTBot|OAI-SearchBot|ChatGPT-User|PerplexityBot|Perplexity-User|ClaudeBot|Claude-SearchBot|Claude-User|Claude-Web|anthropic-ai|Google-Extended|Applebot-Extended|Bytespider|meta-externalagent|Meta-ExternalFetcher|FacebookBot|Amazonbot|DeepSeekBot|YandexAdditional)/i';
    if ($ua && preg_match($bot_regex, $ua)) {
        return true;
    }
    $ref_regex = '/(chatgpt\\.com|chat\\.openai\\.com|perplexity\\.ai|claude\\.ai|gemini\\.google\\.com|copilot\\.microsoft\\.com|deepseek\\.com|grok\\.com|(?:^|\\.|\\/)x\\.ai(?:\\/|$)|you\\.com|alice\\.yandex\\.ru)/i';
    if ($referer && preg_match($ref_regex, $referer)) {
        return true;
    }
    $utm_regex = '/(chatgpt|openai|perplexity|claude|gemini|copilot|deepseek|grok|alice|neuro)/i';
    if ($utm_source && preg_match($utm_regex, $utm_source)) {
        return true;
    }
    return false;
}

function aitm_client_ip() {
    $candidates = [];
    if (!empty($_SERVER['HTTP_CF_CONNECTING_IP'])) {
        $candidates[] = $_SERVER['HTTP_CF_CONNECTING_IP'];
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $parts = explode(',', $_SERVER['HTTP_X_FORWARDED_FOR']);
        if (!empty($parts[0])) {
            $candidates[] = trim($parts[0]);
        }
    }
    if (!empty($_SERVER['REMOTE_ADDR'])) {
        $candidates[] = $_SERVER['REMOTE_ADDR'];
    }
    foreach ($candidates as $ip) {
        $ip = trim($ip);
        if (filter_var($ip, FILTER_VALIDATE_IP)) {
            return $ip;
        }
    }
    return '';
}

$GLOBALS['aitm_req_start'] = microtime(true);

add_action('shutdown', function () {
    if (is_admin() || (defined('DOING_CRON') && DOING_CRON) || (defined('DOING_AJAX') && DOING_AJAX)) {
        return;
    }
    $uri = isset($_SERVER['REQUEST_URI']) ? (string) $_SERVER['REQUEST_URI'] : '/';
    if (preg_match('/\\.(css|js|png|jpg|jpeg|gif|svg|webp|woff2?|ico|map)(\\?.*)?$/i', $uri)) {
        return;
    }
    if (strpos($uri, '/wp-json/') === 0 || strpos($uri, '/wp-cron.php') === 0) {
        return;
    }

    $ua = isset($_SERVER['HTTP_USER_AGENT']) ? substr((string) $_SERVER['HTTP_USER_AGENT'], 0, 512) : '';
    $referer = isset($_SERVER['HTTP_REFERER']) ? substr((string) $_SERVER['HTTP_REFERER'], 0, 1000) : '';
    $utm_source = isset($_GET['utm_source']) ? sanitize_text_field(wp_unslash($_GET['utm_source'])) : '';

    $diagnostic_status = http_response_code();
    if (!$diagnostic_status || $diagnostic_status < 100) $diagnostic_status = is_404() ? 404 : 200;
    aitm_diagnostic_capture($uri, $ua, $diagnostic_status);

    if (!aitm_is_relevant_request($ua, $referer, $utm_source)) {
        return;
    }

    $settings = aitm_get_settings();
    if (empty($settings['api_key']) || empty($settings['signing_secret'])) {
        return;
    }

    $status = http_response_code();
    if (!$status || $status < 100) {
        $status = is_404() ? 404 : 200;
    }
    $elapsed_ms = (int) round((microtime(true) - (float) $GLOBALS['aitm_req_start']) * 1000);
    $path = parse_url($uri, PHP_URL_PATH);
    if (!$path) {
        $path = '/';
    }

    $event_id = wp_generate_uuid4();
    $event = [
        'event_id' => $event_id,
        'occurred_at' => gmdate('c'),
        'url_path' => substr($path, 0, 500),
        'http_status' => (int) $status,
        'request_method' => isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : 'GET',
        'user_agent' => $ua,
        'client_ip' => aitm_client_ip(),
        'referrer' => $referer ?: null,
        'utm_source' => $utm_source ?: null,
        'utm_medium' => isset($_GET['utm_medium']) ? sanitize_text_field(wp_unslash($_GET['utm_medium'])) : null,
        'utm_campaign' => isset($_GET['utm_campaign']) ? sanitize_text_field(wp_unslash($_GET['utm_campaign'])) : null,
        'response_ms' => max(0, $elapsed_ms),
    ];

    global $wpdb;
    $table = aitm_table_name();
    $wpdb->insert($table, [
        'event_id' => $event_id,
        'payload' => wp_json_encode($event),
        'created_at' => current_time('mysql', true),
    ]);

    // Cap local queue size to protect site DB
    $count = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$table}");
    if ($count > AITM_MAX_QUEUE_ROWS) {
        $excess = $count - AITM_MAX_QUEUE_ROWS;
        $wpdb->query($wpdb->prepare("DELETE FROM {$table} ORDER BY id ASC LIMIT %d", $excess));
    }
}, 999);

function aitm_send_batch($is_heartbeat = false) {
    $settings = aitm_get_settings();
    if (empty($settings['ingest_url']) || empty($settings['api_key']) || empty($settings['signing_secret'])) {
        return ['ok' => false, 'message' => 'Заполните Endpoint URL, API-ключ и Signing Secret'];
    }

    global $wpdb;
    $table = aitm_table_name();
    $rows = $is_heartbeat
        ? []
        : $wpdb->get_results($wpdb->prepare("SELECT id, payload FROM {$table} ORDER BY id ASC LIMIT %d", AITM_BATCH_SIZE), ARRAY_A);

    if (!$is_heartbeat && empty($rows)) {
        return ['ok' => true, 'message' => 'Очередь пуста'];
    }

    $events = [];
    $ids = [];
    foreach ($rows as $row) {
        $decoded = json_decode($row['payload'], true);
        if (is_array($decoded)) {
            $events[] = $decoded;
            $ids[] = (int) $row['id'];
        }
    }

    $body = wp_json_encode([
        'batch_id' => wp_generate_uuid4(),
        'plugin_version' => AITM_VERSION,
        'events' => $events,
    ]);

    $timestamp = (string) time();
    $signature = hash_hmac('sha256', $timestamp . '.' . $body, $settings['signing_secret']);

    $response = wp_remote_post($settings['ingest_url'], [
        'timeout' => 5,
        'headers' => [
            'Content-Type' => 'application/json',
            'X-AITM-Key' => $settings['api_key'],
            'X-AITM-Timestamp' => $timestamp,
            'X-AITM-Signature' => $signature,
        ],
        'body' => $body,
    ]);

    $now = current_time('mysql');
    if (is_wp_error($response)) {
        $msg = 'Ошибка сети: ' . $response->get_error_message();
        $settings['last_sync_at'] = $now;
        $settings['last_sync_status'] = $msg;
        update_option(AITM_OPTION_KEY, $settings);
        return ['ok' => false, 'message' => $msg];
    }

    $code = (int) wp_remote_retrieve_response_code($response);
    $resp_body = wp_remote_retrieve_body($response);

    if ($code >= 200 && $code < 300) {
        if (!empty($ids)) {
            $id_list = implode(',', $ids);
            $wpdb->query("DELETE FROM {$table} WHERE id IN ({$id_list})");
        }
        $msg = $is_heartbeat
            ? 'Соединение подтверждено (HTTP ' . $code . ')'
            : 'Отправлено событий: ' . count($ids) . ' (HTTP ' . $code . ')';
        $settings['last_sync_at'] = $now;
        $settings['last_sync_status'] = $msg;
        update_option(AITM_OPTION_KEY, $settings);
        return ['ok' => true, 'message' => $msg];
    }

    $msg = 'Ошибка приёмника HTTP ' . $code . ': ' . substr($resp_body, 0, 200);
    $settings['last_sync_at'] = $now;
    $settings['last_sync_status'] = $msg;
    update_option(AITM_OPTION_KEY, $settings);
    return ['ok' => false, 'message' => $msg];
}

add_action('aitm_flush_queue_event', function () {
    aitm_send_batch(false);
});

// Optional lightweight JS tracker for human AI referrals only
add_action('wp_footer', function () {
    if (is_admin()) {
        return;
    }
    $settings = aitm_get_settings();
    if (empty($settings['enable_js']) || empty($settings['public_token']) || empty($settings['ingest_url'])) {
        return;
    }
    $url = esc_js($settings['ingest_url']);
    $token = esc_js($settings['public_token']);
    echo "<script>(function(){try{var r=document.referrer||'',q=new URLSearchParams(location.search),u=(q.get('utm_source')||'').toLowerCase();var ok=/(chatgpt\\.com|chat\\.openai\\.com|perplexity\\.ai|claude\\.ai|gemini\\.google\\.com|copilot\\.microsoft\\.com|deepseek\\.com|grok\\.com|(?:^|\\.|\\/)x\\.ai(?:\\/|$)|you\\.com|alice\\.yandex\\.ru)/i.test(r)||/(chatgpt|openai|perplexity|claude|gemini|copilot|deepseek|grok|alice|neuro)/i.test(u);if(!ok)return;var k='aitm_s_'+location.pathname;if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1');var b=JSON.stringify({mode:'js_beacon',public_token:'{$token}',event_id:(crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2)),occurred_at:new Date().toISOString(),url_path:location.pathname,referrer:r,utm_source:q.get('utm_source')||null,utm_medium:q.get('utm_medium')||null,utm_campaign:q.get('utm_campaign')||null});if(navigator.sendBeacon){navigator.sendBeacon('{$url}',new Blob([b],{type:'text/plain'}));}else{fetch('{$url}',{method:'POST',credentials:'omit',headers:{'Content-Type':'text/plain'},body:b,keepalive:true});}}catch(e){}})();</script>";
}, 99);

// Admin Settings Page
add_action('admin_menu', function () {
    add_options_page(
        'AI Traffic Monitor',
        'AI Traffic Monitor',
        'manage_options',
        'ai-traffic-monitor',
        'aitm_render_admin_page'
    );
});

function aitm_render_admin_page() {
    if (!current_user_can('manage_options')) {
        return;
    }
    $settings = aitm_get_settings();
    $notice = '';

    if ($_SERVER['REQUEST_METHOD'] === 'POST' && check_admin_referer('aitm_save_settings')) {
        $action = isset($_POST['aitm_action']) ? (string) $_POST['aitm_action'] : '';
        if ($action === 'diagnostic_start') {
            $now = time();
            set_transient('aitm_diagnostic', ['until' => $now + AITM_DIAG_WINDOW, 'expires' => $now + AITM_DIAG_RETENTION, 'rows' => []], AITM_DIAG_RETENTION);
            $notice = 'Временный журнал включён на 15 минут. Повторите проверку сайта в Grok, затем обновите эту страницу.';
        } elseif ($action === 'diagnostic_stop') {
            $state = get_transient('aitm_diagnostic');
            if (is_array($state)) {
                $state['until'] = time();
                set_transient('aitm_diagnostic', $state, max(1, $state['expires'] - time()));
            }
            $notice = 'Сбор остановлен; журнал доступен до истечения часа с момента запуска.';
        } elseif ($action === 'diagnostic_clear') {
            delete_transient('aitm_diagnostic');
            $notice = 'Временный журнал удалён.';
        } elseif ($action === 'flush') {
            $res = aitm_send_batch(false);
            $notice = $res['message'];
        } elseif (isset($_POST['aitm_action']) && $_POST['aitm_action'] === 'heartbeat') {
            $res = aitm_send_batch(true);
            $notice = $res['message'];
        } else {
            $settings['ingest_url'] = esc_url_raw(trim(wp_unslash($_POST['ingest_url'] ?? '')));
            $settings['api_key'] = sanitize_text_field(trim(wp_unslash($_POST['api_key'] ?? '')));
            $settings['signing_secret'] = sanitize_text_field(trim(wp_unslash($_POST['signing_secret'] ?? '')));
            $settings['public_token'] = sanitize_text_field(trim(wp_unslash($_POST['public_token'] ?? '')));
            $settings['enable_js'] = isset($_POST['enable_js']) ? 1 : 0;
            update_option(AITM_OPTION_KEY, $settings);
            $notice = 'Настройки сохранены.';
        }
        $settings = aitm_get_settings();
    }

    global $wpdb;
    $table = aitm_table_name();
    $queue_count = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$table}");

    echo '<div class="wrap"><h1>AI Traffic Monitor — WordPress Pilot</h1>';
    if ($notice) {
        echo '<div class="notice notice-info"><p>' . esc_html($notice) . '</p></div>';
    }
    echo '<p>В очереди на отправку: <strong>' . esc_html((string) $queue_count) . '</strong> | Последняя синхронизация: <strong>' . esc_html($settings['last_sync_at'] ?: 'ещё не выполнялась') . '</strong> (' . esc_html($settings['last_sync_status'] ?: '—') . ')</p>';
    echo '<form method="post">';
    wp_nonce_field('aitm_save_settings');
    echo '<table class="form-table">';
    echo '<tr><th>Endpoint URL</th><td><input type="url" name="ingest_url" class="regular-text" value="' . esc_attr($settings['ingest_url']) . '" required /></td></tr>';
    echo '<tr><th>API Key (X-AITM-Key)</th><td><input type="password" name="api_key" class="regular-text" value="' . esc_attr($settings['api_key']) . '" autocomplete="off" /></td></tr>';
    echo '<tr><th>Signing Secret (HMAC)</th><td><input type="password" name="signing_secret" class="regular-text" value="' . esc_attr($settings['signing_secret']) . '" autocomplete="off" /></td></tr>';
    echo '<tr><th>Public Token (для JS-переходов)</th><td><input type="text" name="public_token" class="regular-text" value="' . esc_attr($settings['public_token']) . '" /></td></tr>';
    echo '<tr><th>JS-трекер AI-переходов</th><td><label><input type="checkbox" name="enable_js" value="1" ' . checked(1, (int) $settings['enable_js'], false) . ' /> Фиксировать подтверждённые человеческие переходы из ChatGPT, Perplexity, Claude, Gemini и др.</label></td></tr>';
    echo '</table>';
    submit_button('Сохранить настройки');
    echo '</form>';
    echo '<form method="post" style="display:inline-block;margin-right:8px;">';
    wp_nonce_field('aitm_save_settings');
    echo '<input type="hidden" name="aitm_action" value="heartbeat" />';
    submit_button('Проверить соединение', 'secondary', 'submit', false);
    echo '</form>';
    echo '<form method="post" style="display:inline-block;">';
    wp_nonce_field('aitm_save_settings');
    echo '<input type="hidden" name="aitm_action" value="flush" />';
    submit_button('Отправить очередь сейчас', 'secondary', 'submit', false);
    echo '</form>';
    echo '<p style="margin-top:16px;color:#555;">Ограничение PHP-плагина: фиксируются только запросы, дошедшие до WordPress. Статические файлы, ранние блокировки Nginx/WAF и ответы из full-page CDN/кэша без запуска PHP не видны плагину — сверяйте расхождения с access.log.</p>';
    aitm_render_diagnostics();
    echo '</div>';
}
`;
}

export function generateWpPluginZip(cfg: WpPluginConfig): Blob {
  const php = generateWpPluginPhp(cfg);
  const uninstallPhp = `<?php
if (!defined('WP_UNINSTALL_PLUGIN')) {
    exit;
}
global $wpdb;
$wpdb->query("DROP TABLE IF EXISTS {$wpdb->prefix}aitm_queue");
delete_option('aitm_pilot_settings');
wp_clear_scheduled_hook('aitm_flush_queue_event');
`;

  const readme = `AI Traffic Monitor — WordPress Pilot (v1.0.2)
Домен: ${cfg.domain}
Endpoint: ${cfg.ingestUrl}

УСТАНОВКА:
1. В админке WordPress откройте: Плагины -> Добавить новый -> Загрузить плагин.
2. Выберите архив ai-traffic-monitor-wp.zip и нажмите «Установить» -> «Активировать».
3. Перейдите в Настройки -> AI Traffic Monitor.
4. Вставьте API Key и Signing Secret (выданные при создании сайта в SEO-Аудит).
   Endpoint URL и Public Token уже предзаполнены.
5. Нажмите «Сохранить настройки», затем «Проверить соединение».

ВРЕМЕННАЯ ДИАГНОСТИКА GROK:
Обновите плагин через загрузку ZIP с заменой установленной версии, не удаляя его (удаление стирает настройки).
В Настройки -> AI Traffic Monitor нажмите «Включить на 15 минут» в блоке временного журнала.
Повторите чтение сайта в Grok, обновите страницу настроек и скачайте журнал CSV.
Журнал ограничен 100 публичными GET/HEAD-запросами и удаляется через час после запуска.
IP, query-параметры, cookies и ключи не сохраняются; записи остаются только в WordPress и не попадают в статистику ИИ.
Если запрос не дошёл до PHP из-за кэша или блокировки, он не появится; время и User-Agent сами по себе не доказывают визит Grok.

СВЕРКА С СЕРВЕРНЫМ ACCESS.LOG (РЕКОМЕНДУЕТСЯ НА ПИЛОТЕ):
Nginx / Apache (подсчёт хитов AI-ботов за сутки):
  grep -iE "GPTBot|OAI-SearchBot|ChatGPT-User|PerplexityBot|Perplexity-User|ClaudeBot|Google-Extended|Bytespider|YandexAdditional" /var/log/nginx/access.log | wc -l

По кодам ответа (проверка ранних 403/429 от WAF/Nginx, которых не видит PHP):
  grep -iE "GPTBot|OAI-SearchBot|PerplexityBot|ClaudeBot" /var/log/nginx/access.log | awk '{print $9}' | sort | uniq -c | sort -rn

Если в access.log заметно больше запросов, чем в плагине, проверьте:
- full-page кэш (Cloudflare, Nginx FastCGI cache, WP Rocket);
- ранние блокировки 403/429 на уровне WAF / хостинга;
- расписание WP-Cron (при низком трафике настройте системный cron: wp-cron.php каждые 5 минут).
`;

  const bytes = buildZipArchive([
    { path: 'ai-traffic-monitor/ai-traffic-monitor.php', content: php },
    { path: 'ai-traffic-monitor/uninstall.php', content: uninstallPhp },
    { path: 'ai-traffic-monitor/README.txt', content: readme },
  ]);

  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' });
}