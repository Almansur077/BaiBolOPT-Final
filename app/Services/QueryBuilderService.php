<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class QueryBuilderService
{
    protected $table;
    protected $user;
    protected $selectFields = ['*'];
    protected $filters = [];
    protected $params = [];
    protected $paramIndex = 1;
    protected $orderByClause = null;
    protected $limitValue = null;
    protected $offsetValue = null;
    protected $countMode = false;
    protected $nestedSelects = [];

    public function __construct($table, $user = null)
    {
        $this->table = $table;
        $this->user = $user;
    }

    public function select($fields, $options = [])
    {
        if (isset($options['count'])) {
            $this->countMode = $options['count'];
        }

        if (is_string($fields)) {
            $this->parseSelectFields($fields);
        }

        return $this;
    }

    protected function parseSelectFields($fields)
    {
        $parts = array_map('trim', explode(',', $fields));
        $this->selectFields = [];

        foreach ($parts as $part) {
            if (preg_match('/^(\w+)\s*\((.*)\)$/', $part, $matches)) {
                $this->nestedSelects[$matches[1]] = $matches[2] === '*' ? '*' : $matches[2];
            } elseif ($part !== '*') {
                $this->selectFields[] = $part;
            } else {
                $this->selectFields = ['*'];
            }
        }

        if (empty($this->selectFields) && empty($this->nestedSelects)) {
            $this->selectFields = ['*'];
        }
    }

    public function eq($column, $value)
    {
        $this->filters[] = "{$this->table}.{$column} = ?";
        $this->params[] = $value;
        return $this;
    }

    public function neq($column, $value)
    {
        $this->filters[] = "{$this->table}.{$column} != ?";
        $this->params[] = $value;
        return $this;
    }

    public function gt($column, $value)
    {
        $this->filters[] = "{$this->table}.{$column} > ?";
        $this->params[] = $value;
        return $this;
    }

    public function gte($column, $value)
    {
        $this->filters[] = "{$this->table}.{$column} >= ?";
        $this->params[] = $value;
        return $this;
    }

    public function lt($column, $value)
    {
        $this->filters[] = "{$this->table}.{$column} < ?";
        $this->params[] = $value;
        return $this;
    }

    public function lte($column, $value)
    {
        $this->filters[] = "{$this->table}.{$column} <= ?";
        $this->params[] = $value;
        return $this;
    }

    public function like($column, $value)
    {
        $this->filters[] = "{$this->table}.{$column} LIKE ?";
        $this->params[] = $value;
        return $this;
    }

    public function ilike($column, $value)
    {
        $this->filters[] = "LOWER({$this->table}.{$column}) LIKE LOWER(?)";
        $this->params[] = $value;
        return $this;
    }

    public function in($column, $values)
    {
        $placeholders = implode(',', array_fill(0, count($values), '?'));
        $this->filters[] = "{$this->table}.{$column} IN ({$placeholders})";
        $this->params = array_merge($this->params, $values);
        return $this;
    }

    public function is($column, $value)
    {
        if ($value === null) {
            $this->filters[] = "{$this->table}.{$column} IS NULL";
        } else {
            $this->filters[] = "{$this->table}.{$column} = ?";
            $this->params[] = $value;
        }
        return $this;
    }

    public function not($column, $operator, $value)
    {
        if ($operator === 'is' && $value === null) {
            $this->filters[] = "{$this->table}.{$column} IS NOT NULL";
        } elseif ($operator === 'eq') {
            $this->filters[] = "{$this->table}.{$column} != ?";
            $this->params[] = $value;
        } elseif ($operator === 'in') {
            $values = is_array($value) ? $value : [$value];
            $placeholders = implode(',', array_fill(0, count($values), '?'));
            $this->filters[] = "{$this->table}.{$column} NOT IN ({$placeholders})";
            $this->params = array_merge($this->params, $values);
        }
        return $this;
    }

    public function or($conditions)
    {
        if (is_string($conditions)) {
            $parts = array_map('trim', explode(',', $conditions));
            $orFilters = [];

            foreach ($parts as $part) {
                if (preg_match('/(\w+)\.(ilike|like|eq)\.(.+)/', $part, $matches)) {
                    $column = $matches[1];
                    $operator = $matches[2];
                    $value = trim($matches[3], '%');

                    if ($operator === 'ilike') {
                        $orFilters[] = "LOWER({$this->table}.{$column}) LIKE LOWER(?)";
                        $this->params[] = "%{$value}%";
                    } elseif ($operator === 'like') {
                        $orFilters[] = "{$this->table}.{$column} LIKE ?";
                        $this->params[] = "%{$value}%";
                    } elseif ($operator === 'eq') {
                        $orFilters[] = "{$this->table}.{$column} = ?";
                        $this->params[] = $value;
                    }
                }
            }

            if (!empty($orFilters)) {
                $this->filters[] = '(' . implode(' OR ', $orFilters) . ')';
            }
        }
        return $this;
    }

    public function order($column, $options = [])
    {
        $direction = isset($options['ascending']) && $options['ascending'] === false ? 'DESC' : 'ASC';
        if ($this->orderByClause) {
            $this->orderByClause .= ", {$column} {$direction}";
        } else {
            $this->orderByClause = "{$column} {$direction}";
        }
        return $this;
    }

    public function limit($count)
    {
        $this->limitValue = $count;
        return $this;
    }

    public function offset($count)
    {
        $this->offsetValue = $count;
        return $this;
    }

    protected function applyRLS()
    {
        if (!$this->user) {
            return;
        }

        $userId = $this->user->id;
        $storeId = $this->user->store_id;
        $role = $this->user->role;

        if ($role === 'owner') {
            return;
        }

        switch ($this->table) {
            case 'profiles':
                if ($role === 'manager' || $role === 'seller' || $role === 'picker' || $role === 'owner') {
                    $this->filters[] = "{$this->table}.store_id = ?";
                    $this->params[] = $storeId;
                } else {
                    $this->filters[] = "{$this->table}.id = ?";
                    $this->params[] = $userId;
                }
                break;

            case 'products':
            case 'categories':
            case 'inventory_transactions':
            case 'inventory_documents':
            case 'order_additional_expenses':
            case 'order_picking_sessions':
                $this->filters[] = "{$this->table}.store_id = ?";
                $this->params[] = $storeId;
                break;

            case 'order_returns':
                // Фильтр через orders: не зависим от наличия store_id в order_returns (совместимость со старыми БД)
                $this->filters[] = "{$this->table}.order_id IN (SELECT id FROM orders WHERE store_id = ?)";
                $this->params[] = $storeId;
                break;

            case 'orders':
                $this->filters[] = "{$this->table}.store_id = ?";
                $this->params[] = $storeId;
                break;

            case 'order_return_items':
                // Фильтр через order_returns -> orders (не зависим от store_id в order_returns)
                $this->filters[] = "{$this->table}.order_return_id IN (SELECT id FROM order_returns WHERE order_id IN (SELECT id FROM orders WHERE store_id = ?))";
                $this->params[] = $storeId;
                break;

            case 'order_items':
            case 'payments':
            case 'order_status_history':
                // These tables don't have store_id, so filter through orders table
                $this->filters[] = "{$this->table}.order_id IN (SELECT id FROM orders WHERE store_id = ?)";
                $this->params[] = $storeId;
                break;

            case 'telegram_bots':
                // Клиенты: разрешаем читать бота любого магазина, в котором у клиента есть заказы (смотрим на seller)
                if ($role === 'customer') {
                    $this->filters[] = "{$this->table}.store_id IN (SELECT o.store_id FROM orders o INNER JOIN profiles p ON p.id = ? AND o.customer_phone = p.phone)";
                    $this->params[] = $userId;
                } else {
                    $this->filters[] = "{$this->table}.store_id = ?";
                    $this->params[] = $storeId;
                }
                break;
            case 'telegram_channel_settings':
            case 'custom_payment_methods':
            case 'additional_expenses':
                $this->filters[] = "{$this->table}.store_id = ?";
                $this->params[] = $storeId;
                break;

            case 'product_publications':
                // Store members can view publications
                $this->filters[] = "{$this->table}.store_id = ?";
                $this->params[] = $storeId;
                break;

            case 'tasks':
                // Сборщик, продавец, менеджер видят только свои задачи и делегированные им; владелец — все по store_id
                if (in_array($role, ['seller', 'manager', 'picker'], true)) {
                    $this->filters[] = "({$this->table}.created_by = ? OR {$this->table}.assigned_to = ?)";
                    $this->params[] = $userId;
                    $this->params[] = $userId;
                }
                break;
        }
    }

    public function buildQuery()
    {
        $this->applyRLS();

        $selectClause = $this->selectFields[0] === '*' 
            ? "{$this->table}.*" 
            : implode(', ', array_map(fn($field) => "{$this->table}.{$field}", $this->selectFields));

        $query = "SELECT {$selectClause} FROM {$this->table}";

        if (!empty($this->filters)) {
            $query .= ' WHERE ' . implode(' AND ', $this->filters);
        }

        if ($this->orderByClause) {
            $query .= ' ORDER BY ' . $this->orderByClause;
        }

        if ($this->limitValue !== null) {
            $query .= ' LIMIT ' . (int)$this->limitValue;
        }

        if ($this->offsetValue !== null) {
            $query .= ' OFFSET ' . (int)$this->offsetValue;
        }

        return ['query' => $query, 'params' => $this->params];
    }

    protected function buildCountQuery()
    {
        // RLS уже применен в buildQuery(), поэтому просто используем существующие фильтры
        $query = "SELECT COUNT(*) as total FROM {$this->table}";

        if (!empty($this->filters)) {
            $query .= ' WHERE ' . implode(' AND ', $this->filters);
        }

        return ['query' => $query, 'params' => $this->params];
    }

    public function execute()
    {
        try {
            $built = $this->buildQuery();
            $results = DB::select($built['query'], $built['params']);

            // Преобразуем объекты stdClass в массивы для корректной сериализации в JSON
            $data = array_map(function($row) {
                return (array) $row;
            }, $results);

            $response = ['data' => $data, 'error' => null];

            // Если нужен точный подсчет, выполняем отдельный запрос COUNT
            if ($this->countMode === 'exact') {
                try {
                    $countBuilt = $this->buildCountQuery();
                    $countResults = DB::select($countBuilt['query'], $countBuilt['params']);
                    $totalCount = $countResults[0]->total ?? 0;
                    $response['count'] = (int)$totalCount;
                } catch (\Exception $e) {
                    // Если подсчет не удался, используем количество возвращенных записей
                    $response['count'] = count($data);
                }
            }

            return $response;
        } catch (\Exception $e) {
            return ['data' => null, 'error' => ['message' => $e->getMessage()]];
        }
    }

    /**
     * Нормализует notification_settings: исправляет случай, когда с фронта пришёл
     * объект-«распакованная строка» (spread строки в JS даёт {"0":"{","1":"\"",...}).
     */
    private function normalizeNotificationSettings(string $table, $value)
    {
        $defaults = [
            'telegram_bots' => ['new_order' => true, 'order_status' => true, 'payment' => true, 'low_stock' => true],
            'customer_chat_ids' => ['order_status' => true, 'promotions' => true],
        ];
        $default = $defaults[$table] ?? null;
        if ($default === null || !Schema::hasColumn($table, 'notification_settings')) {
            return $value;
        }

        if (is_string($value)) {
            $decoded = json_decode($value, true);
            if (is_array($decoded) && $decoded !== []) {
                return $decoded;
            }
            return $default;
        }

        if (is_array($value)) {
            $keys = array_keys($value);
            $numericStringKeys = array_filter($keys, fn($k) => is_string($k) && ctype_digit((string) $k));
            if (count($numericStringKeys) === count($keys) && count($keys) > 0) {
                return $default;
            }
            return $value;
        }

        return is_object($value) ? (array) $value : $default;
    }

    public function insert($data)
    {
        try {
            if (Schema::hasColumn($this->table, 'notification_settings') && array_key_exists('notification_settings', $data)) {
                $data['notification_settings'] = $this->normalizeNotificationSettings($this->table, $data['notification_settings']);
            }

            $now = now()->format('Y-m-d H:i:s');
            if (Schema::hasColumn($this->table, 'created_at') && !array_key_exists('created_at', $data)) {
                $data['created_at'] = $now;
            }
            if (Schema::hasColumn($this->table, 'updated_at') && !array_key_exists('updated_at', $data)) {
                $data['updated_at'] = $now;
            }

            $columns = array_keys($data);
            $values = [];
            $placeholders = [];
            
            // Обрабатываем значения, включая null
            foreach ($data as $key => $value) {
                // JSON/array values: encode to string for SQL driver
                if (is_array($value) || is_object($value)) {
                    $value = json_encode($value, JSON_UNESCAPED_UNICODE);
                }
                // Обработка ISO формата даты для timestamp/datetime полей (MariaDB)
                if ($value !== null && is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/', $value)) {
                    try {
                        $dateTime = new \DateTime($value);
                        $value = $dateTime->format('Y-m-d H:i:s');
                    } catch (\Exception $e) {
                        // оставляем как есть при ошибке парсинга
                    }
                }
                if ($value === null) {
                    $placeholders[] = 'NULL';
                } else {
                    $placeholders[] = '?';
                    $values[] = $value;
                }
            }

            $query = "INSERT INTO {$this->table} (" . implode(', ', $columns) . ") VALUES (" . implode(', ', $placeholders) . ")";
            
            DB::insert($query, $values);
            $id = DB::getPdo()->lastInsertId();

            // Получаем все поля, включая те, которые не были вставлены (будут NULL)
            $result = DB::select("SELECT * FROM {$this->table} WHERE id = ?", [$id]);
            
            // Преобразуем объект stdClass в массив для корректной сериализации в JSON
            $data = $result[0] ?? null;
            if ($data) {
                $data = (array) $data;
            }
            
            return ['data' => $data, 'error' => null];
        } catch (\Exception $e) {
            return ['data' => null, 'error' => ['message' => $e->getMessage()]];
        }
    }

    public function update($data)
    {
        try {
            $this->applyRLS();

            if (Schema::hasColumn($this->table, 'notification_settings') && array_key_exists('notification_settings', $data)) {
                $data['notification_settings'] = $this->normalizeNotificationSettings($this->table, $data['notification_settings']);
            }

            // Автоматически обновлять updated_at при изменении записи
            $now = now()->format('Y-m-d H:i:s');
            if (Schema::hasColumn($this->table, 'updated_at') && !array_key_exists('updated_at', $data)) {
                $data['updated_at'] = $now;
            }

            $updates = [];
            $updateParams = [];
            foreach ($data as $key => $value) {
                // JSON/array values: encode to string for SQL driver
                if (is_array($value) || is_object($value)) {
                    $value = json_encode($value, JSON_UNESCAPED_UNICODE);
                }
                // Обработка null значений для timestamp полей
                if ($value === null) {
                    $updates[] = "{$key} = NULL";
                } else {
                    // Обработка ISO формата даты для timestamp/datetime полей
                    if (is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/', $value)) {
                        // Преобразуем ISO формат (2026-02-02T16:00:21.986Z) в формат MySQL/MariaDB (2026-02-02 16:00:21)
                        try {
                            $dateTime = new \DateTime($value);
                            $value = $dateTime->format('Y-m-d H:i:s');
                        } catch (\Exception $e) {
                            // Если не удалось распарсить, оставляем как есть
                        }
                    }
                    $updates[] = "{$key} = ?";
                    $updateParams[] = $value;
                }
            }

            $whereClause = '';
            $whereParams = [];
            if (!empty($this->filters)) {
                $whereClause = ' WHERE ' . implode(' AND ', $this->filters);
                $whereParams = $this->params;
            }

            $query = "UPDATE {$this->table} SET " . implode(', ', $updates) . $whereClause;
            $allParams = array_merge($updateParams, $whereParams);

            $affected = DB::update($query, $allParams);

            if ($affected === 0) {
                return ['data' => null, 'error' => ['message' => 'No rows updated (record not found or access denied)']];
            }

            // Получаем обновленную запись
            if (!empty($this->filters)) {
                $selectQuery = "SELECT * FROM {$this->table}" . $whereClause;
                $result = DB::select($selectQuery, $whereParams);
                $updatedRecord = $result[0] ?? null;
                
                // Преобразуем объект stdClass в массив для корректной сериализации в JSON
                if ($updatedRecord) {
                    $updatedRecord = (array) $updatedRecord;
                }
            } else {
                $updatedRecord = null;
            }
            
            return ['data' => $updatedRecord, 'error' => null];
        } catch (\Exception $e) {
            return ['data' => null, 'error' => ['message' => $e->getMessage()]];
        }
    }

    public function delete()
    {
        try {
            $this->applyRLS();

            $query = "DELETE FROM {$this->table}";

            if (!empty($this->filters)) {
                $query .= ' WHERE ' . implode(' AND ', $this->filters);
            }

            DB::delete($query, $this->params);
            
            return ['data' => null, 'error' => null];
        } catch (\Exception $e) {
            return ['data' => null, 'error' => ['message' => $e->getMessage()]];
        }
    }
}

