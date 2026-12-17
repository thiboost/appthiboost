export type Language = 'fr' | 'en';

export function getInitialLanguage(): Language {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem('thiboost_user_language') || localStorage.getItem('thiboost_lang');
    if (saved === 'fr' || saved === 'en') return saved;
    if (navigator.language && navigator.language.toLowerCase().startsWith('en')) {
      return 'en';
    }
  }
  return 'fr';
}

export const translations = {
  fr: {
    // Header & Nav
    nav_home: 'Accueil',
    nav_order: 'Commander',
    nav_orders: 'Mes Commandes',
    nav_services: 'Catalogue',
    nav_add_funds: 'Recharger',
    nav_loyalty: 'ThiBoost Point',
    nav_ai_optimizer: 'Optimiseur IA',
    nav_referral: 'Affiliation',
    nav_support: 'Support & Tickets',
    nav_api: 'API Revendeur',
    nav_admin: 'Administration',
    balance: 'Solde',
    free_trial: 'Essai Gratuit',
    login: 'Connexion',
    logout: 'Déconnexion',
    language: 'Langue',
    currency: 'Devise',
    light_mode: 'Clair',
    dark_mode: 'Sombre',
    vip_status_active: 'VIP -15% Actif',
    vip_status_target: 'VIP: -15% dès 10 recharges / 1 mois',

    // VIP Discount
    vip_discount_title: 'Club VIP & -15% de Remise',
    vip_discount_badge: 'Remise VIP -15%',
    vip_discount_active: 'Réduction VIP -15% Active',
    vip_discount_desc_active: 'Votre remise VIP de 15% est automatiquement déduite sur le catalogue et l\'ensemble de vos commandes.',
    vip_discount_desc_inactive: 'Effectuez 10 recharges au cours de 1 mois pour débloquer automatiquement 15% de remise sur chaque commande.',
    vip_privileged_member: 'Membre Privilégié VIP',
    vip_privileged_desc: 'Félicitations ! Vous avez été désigné Membre Privilégié du Club VIP par l\'administration ThiboosT NP. Votre remise de -15% est active en permanence sur l\'ensemble du catalogue.',

    // Add Funds / Payment
    deposit_title: 'Recharge Instantanée de votre Portefeuille',
    deposit_subtitle: 'Passerelle Directe Mobile Money (OM & MOMO)',
    deposit_ussd_intro: 'Actionnez directement le paiement sécurisé sur votre téléphone avec vos comptes récepteurs dédiés Orange Money et MTN MoMo. Le crédit est validé et prêt à l\'emploi.',
    om_label: 'Orange Money',
    om_code_label: 'Orange Money (Cameroun)',
    momo_label: 'MTN MoMo',
    momo_code_label: 'MTN Mobile Money (Cameroun)',
    visa_label: 'Carte Visa / MC',
    choose_method: '1. Choisissez votre Méthode de Paiement',
    define_amount: '2. Définissez le Montant',
    amount_fcfa: 'Montant en Francs CFA (FCFA)',
    amount_usd_equiv: 'Équivalent Crédité sur Solde (USD)',
    promo_code: 'Code Promo / Bonus',
    apply_code: 'Appliquer le code',
    deposit_now: 'Procéder au Paiement',
    verify_deposit: 'Confirmer la Transaction',

    // New Order
    new_order_title: 'Nouvelle Commande Rapide',
    new_order_desc: 'Sélectionnez votre plateforme, service et quantité pour booster votre audience en temps réel.',
    platform_label: 'Plateforme',
    service_label: 'Service',
    link_label: 'Lien du profil ou publication',
    quantity_label: 'Quantité',
    min_label: 'Min',
    max_label: 'Max',
    price_total: 'Total à payer',
    place_order: 'Confirmer la commande',
    insufficient_funds: 'Solde insuffisant pour cette commande.',
    order_success: 'Commande validée avec succès !',

    // Services Catalog
    catalog_title: 'Catalogue des Services ThiboosT NP',
    catalog_subtitle: 'Explorez nos +14 000 services mondiaux et ciblés Afrique aux meilleurs tarifs.',
    search_placeholder: 'Rechercher un service, ID, plateforme...',
    sort_by: 'Trier par',
    rate_per_1k: 'Tarif / 1k',
    speed: 'Vitesse',
    min_max: 'Min / Max',
    guarantee: 'Garantie',
    order_service: 'Commander ce service',

    // Orders
    orders_title: 'Historique de vos Commandes',
    orders_subtitle: 'Suivez le statut d\'avancement, le départ, le restant et rechargez vos commandes.',
    order_id: 'ID Commande',
    status: 'Statut',
    charge: 'Montant',
    start_count: 'Départ',
    remains: 'Restant',
    date: 'Date',
    actions: 'Actions',

    // General
    loading: 'Chargement...',
    refresh: 'Rafraîchir',
    copy: 'Copier',
    copied: 'Copié !',
    save: 'Enregistrer',
    cancel: 'Annuler',
    confirm: 'Confirmer',
    close: 'Fermer',
  },
  en: {
    // Header & Nav
    nav_home: 'Home',
    nav_order: 'New Order',
    nav_orders: 'My Orders',
    nav_services: 'Services',
    nav_add_funds: 'Add Funds',
    nav_loyalty: 'Loyalty & VIP',
    nav_ai_optimizer: 'AI Optimizer',
    nav_referral: 'Affiliate',
    nav_support: 'Support & Tickets',
    nav_api: 'Reseller API',
    nav_admin: 'Administration',
    balance: 'Balance',
    free_trial: 'Free Trial',
    login: 'Log In',
    logout: 'Log Out',
    language: 'Language',
    currency: 'Currency',
    light_mode: 'Light',
    dark_mode: 'Dark',
    vip_status_active: 'VIP -15% Active',
    vip_status_target: 'VIP: -15% at 10 deposits / 1 month',

    // VIP Discount
    vip_discount_title: 'VIP Club & -15% Discount',
    vip_discount_badge: 'VIP -15% Discount',
    vip_discount_active: 'VIP -15% Discount Active',
    vip_discount_desc_active: 'Your 15% VIP discount is automatically applied to all services across the catalog and your orders.',
    vip_discount_desc_inactive: 'Complete 10 deposits within 1 month to automatically unlock a 15% discount on every order.',
    vip_privileged_member: 'VIP Privileged Member',
    vip_privileged_desc: 'Congratulations! You have been granted Privileged VIP Club status by ThiboosT NP administration. Your -15% discount is permanently active across the entire catalog.',

    // Add Funds / Payment
    deposit_title: 'Instant Wallet Deposit',
    deposit_subtitle: 'Direct Mobile Money Gateway (OM & MOMO)',
    deposit_ussd_intro: 'Trigger direct secure payment on your phone with dedicated Orange Money and MTN MoMo accounts. Your balance is credited and ready to use.',
    om_label: 'Orange Money',
    om_code_label: 'Orange Money (Cameroon)',
    momo_label: 'MTN MoMo',
    momo_code_label: 'MTN Mobile Money (Cameroon)',
    visa_label: 'Visa / Mastercard',
    choose_method: '1. Select Payment Method',
    define_amount: '2. Enter Deposit Amount',
    amount_fcfa: 'Amount in CFA Francs (FCFA)',
    amount_usd_equiv: 'Credited Equivalent in USD Balance',
    promo_code: 'Promo Code / Bonus',
    apply_code: 'Apply Code',
    deposit_now: 'Proceed to Payment',
    verify_deposit: 'Confirm Transaction',

    // New Order
    new_order_title: 'Fast New Order',
    new_order_desc: 'Select your platform, service, and quantity to boost your social media audience in real-time.',
    platform_label: 'Platform',
    service_label: 'Service',
    link_label: 'Profile or post URL',
    quantity_label: 'Quantity',
    min_label: 'Min',
    max_label: 'Max',
    price_total: 'Total Cost',
    place_order: 'Confirm Order',
    insufficient_funds: 'Insufficient wallet balance for this order.',
    order_success: 'Order placed successfully!',

    // Services Catalog
    catalog_title: 'ThiboosT NP Services Catalog',
    catalog_subtitle: 'Explore our 14,000+ global and African-targeted services at the best wholesale rates.',
    search_placeholder: 'Search service, ID, platform...',
    sort_by: 'Sort by',
    rate_per_1k: 'Rate / 1k',
    speed: 'Speed',
    min_max: 'Min / Max',
    guarantee: 'Guarantee',
    order_service: 'Order this service',

    // Orders
    orders_title: 'Your Orders History',
    orders_subtitle: 'Track order progress, start count, remaining count, and request refills.',
    order_id: 'Order ID',
    status: 'Status',
    charge: 'Charge',
    start_count: 'Start Count',
    remains: 'Remains',
    date: 'Date',
    actions: 'Actions',

    // General
    loading: 'Loading...',
    refresh: 'Refresh',
    copy: 'Copy',
    copied: 'Copied!',
    save: 'Save',
    cancel: 'Cancel',
    confirm: 'Confirm',
    close: 'Close',
  },
} as const;

export type TranslationKey = keyof typeof translations.fr;

export function t(key: TranslationKey, lang: Language = 'fr'): string {
  const table = translations[lang] || translations.fr;
  return (table as Record<string, string>)[key] || (translations.fr as Record<string, string>)[key] || key;
}
