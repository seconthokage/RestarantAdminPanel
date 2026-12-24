import type { Dict } from './types'
import type { oUz } from './o.uz'

export const oRu: Dict<typeof oUz> = {
  status: { new: 'Новый', accepted: 'Принят', preparing: 'Готовится', ready: 'Готов', served: 'Подан', completed: 'Завершён', cancelled: 'Отменён' },
  tab: { active: 'Активные', new: 'Новые', accepted: 'Принятые', preparing: 'Готовятся', ready: 'Готовы', served: 'Поданы', completed: 'Завершённые', cancelled: 'Отменённые', all: 'Все' },
  type: { all: 'Все типы', dine_in: 'В зале', delivery: 'Доставка' },
  date: { all: 'Все даты', today: 'Сегодня', yesterday: 'Вчера', '7d': 'Последние 7 дней', '30d': 'Последние 30 дней' },
  tableStatus: { available: 'Свободен', occupied: 'Занят', reserved: 'Забронирован', cleaning: 'Уборка' },
  action: { accepted: 'Принять', preparing: 'Начать', ready: 'Готово', served: 'Подан', completed: 'Завершить', cancel: 'Отменить' },
  orders: {
    orderNo: 'Заказ #{n}', newBadge: 'Новых заказов: {n}', newOrder: 'Новый заказ', created: 'Заказ создан', search: 'Номер, клиент или телефон...',
    colNumber: '№', type: 'Тип', table: 'Стол', pickTable: 'Выберите стол', customer: 'Клиент', phone: 'Телефон', address: 'Адрес', status: 'Статус', date: 'Дата',
    items: 'Блюда', notes: 'Комментарий', cancelReason: 'Причина отмены', subtotal: 'Сумма блюд', discount: 'Скидка', deliveryFee: 'Доставка', total: 'Итого', time: 'Время',
    timeline: 'История статусов', cancelTitle: 'Отменить заказ #{n}?', cancelText: 'Заказ нельзя будет восстановить. Укажите причину.',
    emptyTitle: 'Заказы не найдены', emptyText: 'Нет заказов по этому фильтру. Создайте новый заказ или измените фильтр.',
    addDishes: 'Блюда', noDishes: 'Доступных блюд не найдено', less: '{name}: меньше', more: '{name}: больше', submit: 'Оформить заказ',
  },
  kitchen: {
    col_queue: 'Новые', col_preparing: 'Готовятся', col_ready: 'Готовы', empty_queue: 'Новых заказов нет', empty_preparing: 'Нет заказов в работе', empty_ready: 'Нет готовых заказов',
    minutes: '{n} мин', slow: 'Задерживается', late: 'Сильная задержка', waitingAccept: 'Ждёт принятия', waitingPickup: 'Ждёт выдачи',
    open: 'Подробности заказа #{n}', gone: 'Этот заказ уже ушёл из очереди кухни',
  },
  tables: {
    created: 'Стол добавлен', updated: 'Стол обновлён', deleted: 'Стол удалён', add: 'Добавить стол', edit: 'Редактировать стол', name: 'Название стола', capacity: 'Количество мест', save: 'Сохранить',
    allStatuses: 'Все статусы', seats: 'Мест: {n}', inactive: 'Неактивен', noOrder: 'Нет активного заказа', noMatch: 'Нет столов с этим статусом', emptyTitle: 'Столов пока нет',
    emptyText: 'Добавьте стол: для каждого создаётся QR-код.', actions: '{name}: действия', qr: 'QR-код', setStatus: 'Изменить статус', deleteTitle: 'Удалить стол {name}?',
    deleteText: 'Нельзя удалить стол с активным заказом.', qrTitle: '{name}: QR-код', qrAlt: 'QR-код для {name}', copyLink: 'Копировать ссылку', copied: 'Ссылка скопирована',
    downloadPng: 'Скачать PNG', printAll: 'Распечатать все QR-коды', printTitle: 'Печать QR-кодов', print: 'Печать', scanHint: 'Сканируйте, чтобы открыть меню',
  },
  v: {
    tableRequired: 'Выберите стол', nameRequired: 'Имя не короче 2 символов', phoneInvalid: 'Телефон в формате +998XXXXXXXXX', addressRequired: 'Укажите адрес',
    itemsRequired: 'Добавьте хотя бы одно блюдо', minOrder: 'Минимальный заказ: {amount}', tableName: 'Название от 1 до 30 символов', capacity: 'Количество мест от 1 до 30',
  },
  err: {
    restaurant_not_found: 'Ресторан не найден', restaurant_closed: 'Ресторан сейчас закрыт', table_invalid: 'Стол недействителен или принадлежит другому ресторану', rate_limited: 'Слишком много заказов: повторите через минуту',
    items_required: 'В заказе нет блюд', too_many_lines: 'В заказе не более 30 позиций', invalid_quantity: 'Количество: целое число от 1 до 50',
    product_invalid: 'Блюдо не относится к этому ресторану', product_unavailable: 'Блюдо сейчас недоступно', delivery_disabled: 'Доставка отключена',
    delivery_fields: 'Укажите имя, телефон (+998...) и адрес', below_min_order: 'Сумма заказа ниже минимальной', tracking_invalid: 'Заказ не найден',
    invalid_transition: 'Нельзя перейти в этот статус', table_has_orders: 'У стола есть активный заказ', duplicate_name: 'Такое название уже есть', not_found: 'Не найдено',
    reason_required: 'Укажите причину (не менее 5 символов)', invalid_input: 'Некорректные данные',
  },
}
