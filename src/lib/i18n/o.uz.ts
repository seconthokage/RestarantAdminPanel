export const oUz = {
  status: { new: 'Yangi', accepted: 'Qabul qilindi', preparing: 'Tayyorlanmoqda', ready: 'Tayyor', served: 'Berildi', completed: 'Yakunlandi', cancelled: 'Bekor qilindi' },
  tab: { active: 'Faol', new: 'Yangi', accepted: 'Qabul qilingan', preparing: 'Tayyorlanmoqda', ready: 'Tayyor', served: 'Berildi', completed: 'Yakunlangan', cancelled: 'Bekor qilingan', all: 'Barchasi' },
  type: { all: 'Barcha turlar', dine_in: 'Zalda', delivery: 'Yetkazib berish' },
  date: { all: 'Barcha sanalar', today: 'Bugun', yesterday: 'Kecha', '7d': 'Oxirgi 7 kun', '30d': 'Oxirgi 30 kun' },
  tableStatus: { available: 'Boʻsh', occupied: 'Band', reserved: 'Bron qilingan', cleaning: 'Tozalanmoqda' },
  action: { accepted: 'Qabul qilish', preparing: 'Boshlash', ready: 'Tayyor', served: 'Berildi', completed: 'Yakunlash', cancel: 'Bekor qilish' },
  orders: {
    orderNo: 'Buyurtma #{n}', newBadge: '{n} ta yangi buyurtma', newOrder: 'Yangi buyurtma', created: 'Buyurtma yaratildi', search: 'Raqam, mijoz yoki telefon...',
    colNumber: '№', type: 'Turi', table: 'Stol', pickTable: 'Stolni tanlang', customer: 'Mijoz', phone: 'Telefon', address: 'Manzil', status: 'Holat', date: 'Sana',
    items: 'Taomlar', notes: 'Izoh', cancelReason: 'Bekor qilish sababi', subtotal: 'Taomlar summasi', discount: 'Chegirma', deliveryFee: 'Yetkazib berish', total: 'Jami', time: 'Vaqt',
    timeline: 'Holatlar tarixi', cancelTitle: '#{n} buyurtmani bekor qilasizmi?', cancelText: 'Buyurtmani qayta tiklab boʻlmaydi. Sababni yozing.',
    emptyTitle: 'Buyurtmalar topilmadi', emptyText: 'Bu filtrga mos buyurtma yoʻq. Yangi buyurtma yarating yoki filtrni oʻzgartiring.',
    addDishes: 'Taomlar', noDishes: 'Mavjud taom topilmadi', less: '{name}: kamaytirish', more: '{name}: koʻpaytirish', submit: 'Buyurtma berish',
  },
  kitchen: {
    col_queue: 'Yangi', col_preparing: 'Tayyorlanmoqda', col_ready: 'Tayyor', empty_queue: 'Yangi buyurtma yoʻq', empty_preparing: 'Tayyorlanayotgan buyurtma yoʻq', empty_ready: 'Tayyor buyurtma yoʻq',
    minutes: '{n} daq', slow: 'Kechikmoqda', late: 'Juda kech', waitingAccept: 'Qabul qilinishi kutilmoqda', waitingPickup: 'Olib ketilishi kutilmoqda',
  },
  tables: {
    created: 'Stol qoʻshildi', updated: 'Stol yangilandi', deleted: 'Stol oʻchirildi', add: 'Stol qoʻshish', edit: 'Stolni tahrirlash', name: 'Stol nomi', capacity: 'Oʻrinlar soni', save: 'Saqlash',
    allStatuses: 'Barcha holatlar', seats: '{n} oʻrin', inactive: 'Nofaol', noOrder: 'Faol buyurtma yoʻq', noMatch: 'Bu holatdagi stol yoʻq', emptyTitle: 'Hozircha stol yoʻq',
    emptyText: 'Stol qoʻshing: har biri uchun QR-kod yaratiladi.', actions: '{name}: amallar', qr: 'QR kod', setStatus: 'Holatni oʻzgartirish', deleteTitle: '{name} stolini oʻchirasizmi?',
    deleteText: 'Faol buyurtmasi bor stolni oʻchirib boʻlmaydi.', qrTitle: '{name}: QR kod', qrAlt: '{name} uchun QR kod', copyLink: 'Havolani nusxalash', copied: 'Havola nusxalandi',
    downloadPng: 'PNG yuklab olish', printAll: 'Barcha QR kodlarni chop etish', printTitle: 'QR kodlarni chop etish', print: 'Chop etish', scanHint: 'Menyuni koʻrish uchun skanerlang',
  },
  v: {
    tableRequired: 'Stolni tanlang', nameRequired: 'Ism kamida 2 ta belgi', phoneInvalid: 'Telefon +998XXXXXXXXX koʻrinishida boʻlsin', addressRequired: 'Manzilni kiriting',
    itemsRequired: 'Kamida bitta taom qoʻshing', minOrder: 'Minimal buyurtma: {amount}', tableName: 'Nom 1–30 ta belgidan iborat boʻlsin', capacity: 'Oʻrinlar soni 1 dan 30 gacha boʻlsin',
  },
  err: {
    restaurant_not_found: 'Restoran topilmadi', restaurant_closed: 'Restoran hozir yopiq', table_invalid: 'Stol yaroqsiz yoki boshqa restoranga tegishli', rate_limited: 'Juda koʻp buyurtma: bir daqiqadan keyin urinib koʻring',
    items_required: 'Buyurtmada taom yoʻq', too_many_lines: 'Buyurtmada 30 tadan ortiq qator boʻlmasin', invalid_quantity: 'Miqdor 1 dan 50 gacha butun son boʻlsin',
    product_invalid: 'Taom bu restoranga tegishli emas', product_unavailable: 'Taom hozir mavjud emas', delivery_disabled: 'Yetkazib berish oʻchirilgan',
    delivery_fields: 'Ism, telefon (+998...) va manzilni toʻgʻri kiriting', below_min_order: 'Buyurtma minimal summadan kam', tracking_invalid: 'Buyurtma topilmadi',
    invalid_transition: 'Bu holatga oʻtib boʻlmaydi', table_has_orders: 'Stolda faol buyurtma bor', duplicate_name: 'Bu nom allaqachon mavjud', not_found: 'Topilmadi',
    reason_required: 'Sababni yozing (kamida 5 belgi)', invalid_input: 'Kiritilgan maʼlumotlar notoʻgʻri',
  },
} as const
