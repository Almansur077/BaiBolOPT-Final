-- MariaDB / MySQL. Выполняй выбранные блоки в нужной базе через вкладку SQL.
-- 1. Убедись, что открыл базу того же сайта. Найди id магазина по поддомену.
SELECT DATABASE() AS current_database;
SELECT id, name, subdomain FROM stores ORDER BY id;

-- 2. Замени 1 на id своего магазина. Верни последние 10 заказов, включая гостей.
SELECT o.id, o.order_number, o.created_at, o.status, o.customer_name,
       o.customer_phone, o.customer_id, p.full_name AS profile_name,
       p.phone AS profile_phone, o.total_amount, o.paid_amount, o.debt_amount
FROM orders AS o
LEFT JOIN profiles AS p ON p.id = o.customer_id
WHERE o.store_id = 1
ORDER BY o.created_at DESC, o.id DESC LIMIT 10;

-- 3. Найди конкретный заказ. Замени 1 и OPT42 в этом и следующих блоках.
SELECT o.id, o.order_number, o.customer_name, o.customer_phone,
       o.customer_id, p.full_name, p.phone, o.delivery_city, o.status
FROM orders o LEFT JOIN profiles p ON p.id = o.customer_id
WHERE o.store_id = 1 AND o.order_number = 'OPT42';

-- 4. Товары и цены на момент покупки.
SELECT i.product_name, i.product_sku, i.variant_name, i.quantity,
       i.price, i.subtotal, i.product_id, i.product_variant_id
FROM orders o JOIN order_items i ON i.order_id = o.id
WHERE o.store_id = 1 AND o.order_number = 'OPT42';

-- 5. Платежи, события и возвраты запрашиваем отдельно.
SELECT p.amount, p.payment_method, p.created_at
FROM orders o JOIN payments p ON p.order_id = o.id
WHERE o.store_id = 1 AND o.order_number = 'OPT42' ORDER BY p.id;
SELECT h.old_status, h.status, h.created_at, a.full_name AS changed_by
FROM orders o JOIN order_status_history h ON h.order_id = o.id
LEFT JOIN profiles a ON a.id = h.changed_by
WHERE o.store_id = 1 AND o.order_number = 'OPT42' ORDER BY h.id;
SELECT r.id, r.return_amount, r.return_reason, r.returned_at
FROM orders o JOIN order_returns r ON r.order_id = o.id
WHERE o.store_id = 1 AND o.order_number = 'OPT42';

-- 6. Если знаешь только телефон, подставь последние цифры. Возможны совпадения.
SELECT id, order_number, customer_name, customer_phone, created_at
FROM orders WHERE store_id = 1 AND
REGEXP_REPLACE(customer_phone, '[^0-9]', '') LIKE '%1234567'
ORDER BY created_at DESC, id DESC LIMIT 20;

-- 7. Фактическая структура и внешние ключи базы на сервере.
SHOW TABLES;
SHOW CREATE TABLE orders;
SELECT TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL
ORDER BY TABLE_NAME, COLUMN_NAME;
