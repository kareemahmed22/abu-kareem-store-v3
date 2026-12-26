import type { Product, ProductCategoryId } from "./types";

/**
 * Preview catalog of real satellite-shop product types, shown only when
 * SHOW_PLACEHOLDER_PRODUCTS=true (never from the database). Product types
 * follow Egyptian satellite retailers' catalogs; descriptions are original.
 * No prices or stock are claimed: ask on WhatsApp for both.
 */
const catalog: ReadonlyArray<{
  slug: string;
  name: string;
  categoryId: ProductCategoryId;
  description: string;
  image: string;
}> = [
  // الرسيفرات
  { slug: "receiver-hd-mini", name: "رسيفر HD ميني", categoryId: "receivers", description: "رسيفر صغير الحجم لقنوات النايل سات بجودة HD، مناسب للشاشات الحديثة ويدعم ترتيب القنوات العربية.", image: "https://cdn-shopkit.com/usercontent/mbr-shop/media/images/a836ce4-174439-amiko-mini-hd265-recetor-sattt.jpeg" },
  { slug: "receiver-full-hd-wifi", name: "رسيفر Full HD بواي فاي", categoryId: "receivers", description: "رسيفر بجودة Full HD مع اتصال واي فاي لتشغيل التطبيقات وتحديث القنوات من الإنترنت.", image: "https://amikoreceiver.com/wp-content/uploads/2023/11/amiko_hd_8155-promo.jpg" },
  { slug: "receiver-4k", name: "رسيفر 4K للشاشات الكبيرة", categoryId: "receivers", description: "رسيفر بدقة 4K للشاشات الكبيرة، صورة أوضح للقنوات الرياضية والأفلام.", image: "https://4tv.shop/content/images/20/870x585l80mc0/69431069343888.jpg" },
  { slug: "receiver-central-dish", name: "رسيفر دش مركزي", categoryId: "receivers", description: "رسيفر متوافق مع أنظمة الدش المركزي في العمارات، يشتغل على مخرج واحد من الشبكة.", image: "https://www.elektro4000.de/images/product_images/popup_images/Televes-SAT-Ausseneinheit-AE8616-2526456_0.webp" },
  { slug: "receiver-multi-satellite", name: "رسيفر متعدد الأقمار", categoryId: "receivers", description: "رسيفر يدعم استقبال أكتر من قمر مع دايزك، للي عاوز نايل سات وأقمار أوروبية على طبق واحد أو أكتر.", image: "https://ae01.alicdn.com/kf/HTB16tp4RpXXXXb9apXXq6xXFXXXo/Digital-Terrestrial-Satellite-TV-Receiver-Combo-dvb-t2-S2-HD-1080P-dvb-t2-dvb-s2-tv.jpg" },
  // الأطباق والعدسات
  { slug: "dish-70", name: "طبق دش 70 سم", categoryId: "dishes", description: "طبق استقبال 70 سم مناسب للنايل سات في أغلب المناطق، خفيف وسهل التركيب.", image: "https://www.orbitadigital.com/280036-large_default/triax-dap-710-satellite-dish-70cm-ral-1013-white.jpg" },
  { slug: "dish-85", name: "طبق دش 85 سم", categoryId: "dishes", description: "طبق 85 سم بإشارة أقوى وثبات أفضل، اختيار شائع للبيوت والشقق.", image: "https://catena.si/wp-content/uploads/2024/03/sat-antena-85cm-fe-web-4.png" },
  { slug: "dish-100", name: "طبق دش 100 سم", categoryId: "dishes", description: "طبق متر للأقمار الأضعف أو الدش المركزي، إشارته أثبت خصوصًا في الشتا والمطر.", image: "https://www.dnd.hu/uploads/termek_pic/Amiko_M100.jpg" },
  { slug: "lnb-single", name: "عدسة LNB مخرج واحد", categoryId: "dishes", description: "وحدة استقبال LNB لمخرج واحد، لتشغيل رسيفر واحد على الطبق.", image: "https://ae04.alicdn.com/kf/Sb8e3d59dbb8f40a197b009e3a2a0e0a2q.jpg" },
  { slug: "lnb-twin-quad", name: "عدسة LNB اتنين وأربعة مخرج", categoryId: "dishes", description: "عدسات بمخرجين أو أربعة لتشغيل أكتر من رسيفر في غرف مختلفة من طبق واحد.", image: "https://www.dagimarket.com/1857702-home_default/tele-system-twin-2-convertitori-abbassatore-di-frequenza-low-noise-block-lnb-grigio-bianco.jpg" },
  { slug: "lnb-quattro-central", name: "عدسة كواترو للدش المركزي", categoryId: "dishes", description: "عدسة Quattro مخصصة لأنظمة الدش المركزي مع المالتي سويتش لتوزيع الإشارة على الشقق.", image: "https://www.televes.com/media/catalog/product/cache/8b5c4868bcf0d2edd78a91ade7eeafb3/i/p/ipr05180005_0_38673.png" },
  // الإكسسوارات
  { slug: "cable-rg6", name: "سلك دش RG6 نحاس", categoryId: "accessories", description: "كابل إشارة RG6 بقلب نحاسي، بيتباع بالمتر أو لفات حسب طول التوصيلة.", image: "https://i.ebayimg.com/images/g/9OUAAOSw1tZnv3P7/s-l1600.jpg" },
  { slug: "diseqc-4x1", name: "دايزك 4×1 لتجميع الأقمار", categoryId: "accessories", description: "مفتاح دايزك بيجمع إشارة لحد أربعة أطباق أو عدسات على رسيفر واحد.", image: "https://ae04.alicdn.com/kf/S62e02929ae6a4b0294ce992c1f09784cQ.jpg" },
  { slug: "multiswitch-central", name: "مالتي سويتش دش مركزي", categoryId: "accessories", description: "موزع إشارة لأنظمة الدش المركزي بعدد مخارج حسب عدد الشقق.", image: "https://cdn.expert.de/08/9d/ec/d96952555bbc80c311dba361181636da69/Abbildung_2345862.jpeg.jpeg" },
  { slug: "f-connectors", name: "صواميل وكونكتورات F", categoryId: "accessories", description: "وصلات F لتركيب السلك على العدسة والرسيفر، توصيلة محكمة تحافظ على قوة الإشارة.", image: "https://m.media-amazon.com/images/I/71DxeP3lLjL.jpg" },
  { slug: "satellite-finder", name: "جهاز ضبط إشارة سات فايندر", categoryId: "accessories", description: "جهاز قياس بيساعد في ضبط اتجاه الطبق على القمر بدقة أثناء التركيب.", image: "https://ae01.alicdn.com/kf/HTB1PnS1hhTpK1RjSZFGq6AHqFXa1/Original-Plastic-Black-Mini-Digital-LCD-Display-Satellite-Signal-Finder-Meter-Tester-With-Excellent-Sensitivity.jpg" },
  { slug: "dish-mount-arm", name: "حامل وذراع طبق دش", categoryId: "accessories", description: "حوامل حديدية لتثبيت الطبق على السطح أو الحيطة بثبات ضد الهوا.", image: "https://www.erard.com/3824-large_default/l-shaped-wall-mount-for-o1m-satellite-dish.jpg" },
  { slug: "receiver-power-adapter", name: "محول كهرباء رسيفر", categoryId: "accessories", description: "أدابتر بديل لتشغيل الرسيفرات الميني، اسأل عن التوافق مع موديل جهازك.", image: "https://fluxelectronix.com/wp-content/uploads/2024/07/Power-Adapter1-1024x1024.webp" },
  // الريموتات
  { slug: "remote-receiver", name: "ريموت رسيفر HD", categoryId: "remotes", description: "ريموت بديل لأغلب رسيفرات HD، ابعت صورة الريموت القديم للتأكد من التوافق.", image: "https://mivarom.de/11647-large_default/pilot-do-odbiornika-satelitarnego-hd-2000.jpg" },
  { slug: "remote-tv", name: "ريموت شاشة", categoryId: "remotes", description: "ريموتات بديلة للشاشات بموديلات مختلفة، التوافق حسب نوع الشاشة.", image: "https://m.media-amazon.com/images/I/51Qwdir9jWL.jpg" },
  { slug: "remote-universal", name: "ريموت متعدد الاستخدامات", categoryId: "remotes", description: "ريموت واحد يشتغل على أكتر من جهاز بعد ضبطه على نوع كل جهاز.", image: "https://m.media-amazon.com/images/I/618KKi2XWcL.jpg" },
  // الشاشات
  { slug: "tv-32-hd", name: "شاشة 32 بوصة HD", categoryId: "screens", description: "شاشة 32 بوصة بجودة HD مناسبة للغرف والمطابخ، تشتغل مع أي رسيفر خارجي.", image: "https://sc04.alicdn.com/kf/H702dbd8071df46888c7dedca4d3fd8d6L.jpg" },
  { slug: "tv-43-full-hd", name: "شاشة 43 بوصة Full HD", categoryId: "screens", description: "شاشة 43 بوصة بجودة Full HD للصالة، صورة واضحة للقنوات والماتشات.", image: "https://tectone.com.tr/media/products/images/tcTnv6OTOGLIpx7S65egkJGaYYGxWQU994R4ggxA.jpg" },
  { slug: "tv-55-4k-smart", name: "شاشة 55 بوصة سمارت 4K", categoryId: "screens", description: "شاشة سمارت 55 بوصة بدقة 4K وتطبيقات إنترنت، صورة كبيرة وواضحة للأفلام والماتشات.", image: "https://orbitelectronics21.nyc3.cdn.digitaloceanspaces.com/OrbitElectronics/Televisions%20/smart%204k%2055%20%20led%20inch.webp" },
  // حوامل الشاشات
  { slug: "tv-wall-mount-fixed", name: "حامل شاشة ثابت للحيطة", categoryId: "screens", description: "حامل حيطة ثابت للشاشات بمقاسات مختلفة، تثبيت آمن وتوفير مساحة.", image: "https://bd-live-21.slatic.net/kf/Sc802159c30444b9492e00a3fecb4c61dl.jpg" },
  { slug: "tv-wall-mount-arm", name: "حامل شاشة بذراع متحرك", categoryId: "screens", description: "حامل بذراع بيتحرك ويميل لتظبيط زاوية المشاهدة من أي مكان في الأوضة.", image: "https://cdnru.4stand.com/large2x/f5/a6/f5a6f2b8808005d2d6e24c73d6177e65ee9a07ba.webp" },
];


/** Generic, honest comparison notes per product type (no invented figures). */
const comparisonDetails: Record<string, { specs: {label:string;value:string}[]; pros: string[]; cons: string[] }> = {
  "receiver-hd-mini": { specs: [{"label": "الدقة", "value": "HD"}, {"label": "الحجم", "value": "ميني"}, {"label": "الاتصال", "value": "بدون واي فاي"}], pros: ["صغير وبيستخبى ورا الشاشة", "مناسب للقنوات الأساسية"], cons: ["مفيهوش تطبيقات إنترنت", "مش هيطلع دقة 4K على شاشة كبيرة"] },
  "receiver-full-hd-wifi": { specs: [{"label": "الدقة", "value": "Full HD"}, {"label": "الاتصال", "value": "واي فاي"}, {"label": "التطبيقات", "value": "يدعم تطبيقات إنترنت"}], pros: ["تحديث قنوات وتطبيقات من النت", "صورة أوضح من HD العادي"], cons: ["محتاج إنترنت ثابت للتطبيقات", "أغلى عادة من الميني"] },
  "receiver-4k": { specs: [{"label": "الدقة", "value": "4K"}, {"label": "مناسب لـ", "value": "شاشات كبيرة"}], pros: ["أعلى دقة متاحة للقنوات والأفلام", "ممتاز مع الشاشات الكبيرة"], cons: ["محتاج شاشة 4K عشان تستفيد", "سعره أعلى من الفئات الأقل"] },
  "receiver-central-dish": { specs: [{"label": "النظام", "value": "دش مركزي"}, {"label": "التوصيل", "value": "مخرج شبكة واحد"}], pros: ["متوافق مع شبكات العمارات", "مش محتاج طبق خاص"], cons: ["مش بيشتغل على طبق فردي عادي", "القنوات حسب شبكة العمارة"] },
  "receiver-multi-satellite": { specs: [{"label": "الأقمار", "value": "أكتر من قمر"}, {"label": "التحكم", "value": "دايزك"}], pros: ["نايل سات وأقمار تانية من جهاز واحد", "مرونة في اختيار القنوات"], cons: ["تركيبه وضبطه أعقد", "محتاج أطباق أو عدسات إضافية"] },
  "dish-70": { specs: [{"label": "المقاس", "value": "70 سم"}, {"label": "الاستخدام", "value": "نايل سات غالبًا"}], pros: ["خفيف وسهل التركيب", "مناسب لأغلب المناطق"], cons: ["هامش إشارة أقل في المطر", "مش مناسب للأقمار الضعيفة"] },
  "dish-85": { specs: [{"label": "المقاس", "value": "85 سم"}, {"label": "الاستخدام", "value": "نايل سات وأقمار قريبة"}], pros: ["إشارة أقوى وثبات أفضل", "اختيار متوازن للبيوت"], cons: ["أكبر وأتقل من 70 سم", "محتاج تثبيت كويس ضد الهوا"] },
  "dish-100": { specs: [{"label": "المقاس", "value": "100 سم"}, {"label": "الاستخدام", "value": "أقمار ضعيفة / مركزي"}], pros: ["هامش إشارة مريح في الشتاء", "ينفع للأقمار الأضعف"], cons: ["حجم كبير ومحتاج مكان", "تركيبه أصعب من الأصغر"] },
  "lnb-single": { specs: [{"label": "المخارج", "value": "مخرج واحد"}, {"label": "يشغّل", "value": "رسيفر واحد"}], pros: ["أبسط وأرخص اختيار", "تركيب سهل"], cons: ["رسيفر واحد بس", "مش مناسب لأكتر من غرفة"] },
  "lnb-twin-quad": { specs: [{"label": "المخارج", "value": "2 أو 4"}, {"label": "يشغّل", "value": "أكتر من رسيفر"}], pros: ["كل غرفة رسيفر مستقل", "طبق واحد يكفي البيت"], cons: ["محتاج سلك لكل مخرج", "أغلى من المخرج الواحد"] },
  "lnb-quattro-central": { specs: [{"label": "النوع", "value": "Quattro"}, {"label": "النظام", "value": "دش مركزي مع مالتي سويتش"}], pros: ["مصمم لتوزيع الإشارة على الشقق", "ثبات في الأنظمة المركزية"], cons: ["مش بيشتغل لوحده من غير مالتي سويتش", "مش للاستخدام الفردي"] },
  "cable-rg6": { specs: [{"label": "النوع", "value": "RG6"}, {"label": "القلب", "value": "نحاس"}, {"label": "البيع", "value": "بالمتر أو لفات"}], pros: ["فقد إشارة أقل من السلك الرديء", "يعيش أطول بره البيت"], cons: ["النحاس أغلى من البدائل", "الطول الزيادة بيضعف الإشارة"] },
  "diseqc-4x1": { specs: [{"label": "المداخل", "value": "4"}, {"label": "المخرج", "value": "واحد للرسيفر"}], pros: ["يجمع أطباق وعدسات على رسيفر واحد", "تبديل أقمار من الريموت"], cons: ["محتاج رسيفر يدعم دايزك", "كل مدخل محتاج سلكه"] },
  "multiswitch-central": { specs: [{"label": "النظام", "value": "دش مركزي"}, {"label": "المخارج", "value": "حسب عدد الشقق"}], pros: ["يوزع الإشارة على شقق كتير", "كل شقة مستقلة"], cons: ["محتاج عدسة كواترو", "تركيبه محتاج فني"] },
  "f-connectors": { specs: [{"label": "النوع", "value": "F"}, {"label": "الاستخدام", "value": "توصيل السلك"}], pros: ["توصيلة محكمة من غير فقد", "رخيصة ومتوفرة"], cons: ["المقاس لازم يناسب السلك", "التركيب الغلط بيضعف الإشارة"] },
  "satellite-finder": { specs: [{"label": "الوظيفة", "value": "قياس وضبط إشارة"}], pros: ["ضبط أسرع وأدق للطبق", "بيوفر وقت التركيب"], cons: ["محتاج تعلم بسيط لاستخدامه", "مش بديل عن خبرة الفني"] },
  "dish-mount-arm": { specs: [{"label": "الخامة", "value": "حديد"}, {"label": "التثبيت", "value": "سطح أو حيطة"}], pros: ["ثبات ضد الهوا", "يناسب أغلب الأطباق"], cons: ["محتاج تثبيت بمسامير قوية", "المقاس لازم يناسب الطبق"] },
  "receiver-power-adapter": { specs: [{"label": "الاستخدام", "value": "تشغيل رسيفر ميني"}], pros: ["بديل سريع للأدابتر التالف", "حجم صغير"], cons: ["التوافق حسب الموديل والفولت", "الغلط فيه ممكن يضر الجهاز"] },
  "remote-receiver": { specs: [{"label": "التوافق", "value": "أغلب رسيفرات HD"}], pros: ["بديل جاهز لو الريموت ضاع", "أزرار مألوفة"], cons: ["التوافق مش مضمون لكل موديل", "ابعت صورة القديم للتأكد"] },
  "remote-tv": { specs: [{"label": "التوافق", "value": "حسب نوع الشاشة"}], pros: ["يتحكم في الشاشة مباشرة", "بديل للريموت الأصلي"], cons: ["لازم مطابقة الموديل", "بعض الأزرار ممكن تختلف"] },
  "remote-universal": { specs: [{"label": "الأجهزة", "value": "أكتر من جهاز"}, {"label": "الضبط", "value": "حسب نوع كل جهاز"}], pros: ["ريموت واحد بدل كذا ريموت", "بيقلل الزحمة"], cons: ["محتاج ضبط لكل جهاز", "مش كل الوظائف بتشتغل دايمًا"] },
  "tv-32-hd": { specs: [{"label": "المقاس", "value": "32 بوصة"}, {"label": "الدقة", "value": "HD"}, {"label": "سمارت", "value": "حسب الموديل"}], pros: ["مناسبة للغرف والمطابخ", "سعرها عادة الأقل"], cons: ["صغيرة على الصالة", "دقة أقل من الكبار"] },
  "tv-43-full-hd": { specs: [{"label": "المقاس", "value": "43 بوصة"}, {"label": "الدقة", "value": "Full HD"}], pros: ["توازن حجم وصورة للصالة", "واضحة للقنوات والماتشات"], cons: ["مش 4K", "أكبر من احتياج الغرف الصغيرة"] },
  "tv-55-4k-smart": { specs: [{"label": "المقاس", "value": "55 بوصة"}, {"label": "الدقة", "value": "4K"}, {"label": "سمارت", "value": "تطبيقات إنترنت"}], pros: ["شاشة كبيرة بصورة 4K واضحة", "تطبيقات إنترنت من الشاشة نفسها"], cons: ["محتاجة مسافة مشاهدة مناسبة", "سعرها الأعلى عادة"] },
  "tv-wall-mount-fixed": { specs: [{"label": "النوع", "value": "ثابت"}, {"label": "التثبيت", "value": "على الحيطة"}], pros: ["يوفر مساحة وشكل نضيف", "ثبات عالي"], cons: ["زاوية مشاهدة ثابتة", "الوصول للوصلات أصعب"] },
  "tv-wall-mount-arm": { specs: [{"label": "النوع", "value": "ذراع متحرك"}, {"label": "الحركة", "value": "ميل ودوران"}], pros: ["زاوية مشاهدة من أي مكان", "يوصل للوصلات بسهولة"], cons: ["محتاج حيطة قوية", "أغلى من الثابت"] },
};

export const placeholderProducts: Product[] = catalog.map(({ image, ...item }) => ({
  ...item,
  pricePiasters: null,
  availability: "on_request",
  images: [{ src: image, alt: item.name }],
  isPlaceholder: true,
  ...comparisonDetails[item.slug],
}));
