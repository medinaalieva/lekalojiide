#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# LEKALOZHIYDE — STAGE 8.3: AUTOMATED BACKUP & RESTORE INTEGRITY AUDIT
# ==============================================================================
# Автор/ответственный: Адилет (admin@lekalojiide.com)
# Назначение: Независимая проверка создания резервной копии PostgreSQL (pg_dump),
# валидации целостности архива и тестового восстановления в изолированную БД.
# ==============================================================================

DB_HOST="localhost"
DB_PORT="5432"
DB_USER="user"
SRC_DB="lekalo_zhiide"
TEST_DB="lekalo_zhiide_restore_test"
BACKUP_FILE="/tmp/lekalo_zhiide_backup_stage8_3.dump"

echo "========================================================================"
echo "▶ STAGE 8.3: POSTGRESQL BACKUP & RESTORE INTEGRITY PROCEDURE"
echo "  Дата: $(date -u +"%Y-%m-%dT%H:%M:%SZ")"
echo "  Исходная БД: ${SRC_DB} (Host: ${DB_HOST}:${DB_PORT}, User: ${DB_USER})"
echo "  Тестовая БД: ${TEST_DB}"
echo "========================================================================"

# Шаг 1: Создание резервной копии (pg_dump в кастомном бинарном формате -Fc)
echo ""
echo "[ШАГ 1] Выполнение pg_dump (Custom Archive -Fc)..."
rm -f "${BACKUP_FILE}"
pg_dump -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -Fc -d "${SRC_DB}" -f "${BACKUP_FILE}"

DUMP_SIZE=$(stat -f%z "${BACKUP_FILE}" 2>/dev/null || stat -c%s "${BACKUP_FILE}")
echo "✔ Дамп успешно создан: ${BACKUP_FILE}"
echo "  Размер архива: ${DUMP_SIZE} байт ($(( DUMP_SIZE / 1024 )) КБ)"

# Шаг 2: Валидация структуры и оглавления архива (pg_restore --list)
echo ""
echo "[ШАГ 2] Проверка оглавления и целостности архива (pg_restore --list)..."
TOC_LINES=$(pg_restore --list "${BACKUP_FILE}" | wc -l | tr -d ' ')
echo "✔ Оглавление архива валидно: найдено ${TOC_LINES} записей каталога метаданных и данных"

# Шаг 3: Подготовка изолированной тестовой БД
echo ""
echo "[ШАГ 3] Подготовка изолированной тестовой БД ${TEST_DB}..."
dropdb --if-exists -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" "${TEST_DB}"
createdb -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" "${TEST_DB}"
echo "✔ Чистая тестовая база данных ${TEST_DB} создана"

# Шаг 4: Тестовое восстановление (pg_restore)
echo ""
echo "[ШАГ 4] Выполнение pg_restore в ${TEST_DB}..."
pg_restore -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d "${TEST_DB}" "${BACKUP_FILE}"
echo "✔ Восстановление схемы и данных завершено без критических ошибок"

# Шаг 5: Сверка целостности и количества строк по всем таблицам
echo ""
echo "[ШАГ 5] Сверка количества строк между ${SRC_DB} и ${TEST_DB}:"
echo "------------------------------------------------------------------------"
printf "%-30s | %-12s | %-12s | %-8s\n" "Таблица" "Исходная БД" "Восстановл." "Статус"
echo "------------------------------------------------------------------------"

TABLES=(
  "users"
  "categories"
  "products"
  "sizes"
  "heights"
  "formats"
  "product_variants"
  "digital_files"
  "file_versions"
  "product_images"
  "product_models_3d"
  "product_technical_drawings"
  "product_technical_drawing_versions"
  "product_instructions"
  "carts"
  "cart_items"
  "orders"
  "order_items"
  "purchase_entitlements"
  "download_logs"
)

ALL_MATCH=true

for TBL in "${TABLES[@]}"; do
  COUNT_SRC=$(psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d "${SRC_DB}" -tAc "SELECT count(*) FROM ${TBL};" 2>/dev/null || echo "N/A")
  COUNT_DST=$(psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d "${TEST_DB}" -tAc "SELECT count(*) FROM ${TBL};" 2>/dev/null || echo "N/A")

  if [ "${COUNT_SRC}" = "${COUNT_DST}" ] && [ "${COUNT_SRC}" != "N/A" ]; then
    STATUS="✔ OK"
  else
    STATUS="✖ MISMATCH"
    ALL_MATCH=false
  fi

  printf "%-30s | %-12s | %-12s | %-8s\n" "${TBL}" "${COUNT_SRC}" "${COUNT_DST}" "${STATUS}"
done

echo "------------------------------------------------------------------------"

# Шаг 6: Проверка единственного администратора в восстановленной БД
echo ""
echo "[ШАГ 6] Проверка административных учетных записей в восстановленной БД:"
ADMIN_EMAILS=$(psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d "${TEST_DB}" -tAc "SELECT email FROM users WHERE role = 'ADMIN';")
ADMIN_COUNT=$(echo "${ADMIN_EMAILS}" | grep -c . || true)

echo "  Администраторы: ${ADMIN_EMAILS}"
if [ "${ADMIN_COUNT}" -eq 1 ] && [ "${ADMIN_EMAILS}" = "admin@lekalojiide.com" ]; then
  echo "✔ Пройдено: В восстановленной базе ровно 1 администратор — Адилет (admin@lekalojiide.com)"
else
  echo "✖ Ошибка: Несоответствие учетных записей администратора (насчитано ${ADMIN_COUNT})"
  ALL_MATCH=false
fi

# Шаг 7: Безопасная очистка тестовой БД и временного дампа
echo ""
echo "[ШАГ 7] Безопасная очистка временных ресурсов..."
dropdb -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" "${TEST_DB}"
rm -f "${BACKUP_FILE}"
echo "✔ Тестовая БД ${TEST_DB} удалена"
echo "✔ Временный файл дампа ${BACKUP_FILE} удален"

echo ""
if [ "${ALL_MATCH}" = true ]; then
  echo "========================================================================"
  echo "✔ ВСЕ ТЕСТЫ РЕЗЕРВНОГО КОПИРОВАНИЯ И ВОССТАНОВЛЕНИЯ УСПЕШНО ПРОЙДЕНЫ"
  echo "========================================================================"
  exit 0
else
  echo "========================================================================"
  echo "✖ ОБНАРУЖЕНЫ РАСХОЖДЕНИЯ В ПРОЦЕДУРЕ РЕЗЕРВНОГО КОПИРОВАНИЯ"
  echo "========================================================================"
  exit 1
fi
