-- Friendlier storefront category descriptions (copy only, no schema change).
-- Written as a file for the owner to apply later; not applied automatically.
update public.categories
set description = 'رسيفرات HD و4K لكل الشاشات'
where slug = 'receivers';

update public.categories
set description = 'ريموتات للرسيفر والشاشة وريموت متعدد'
where slug = 'remotes';

update public.categories
set description = 'شاشات وحوامل تثبيت'
where slug = 'screens';

update public.categories
set description = 'أطباق وعدسات لإشارة أقوى'
where slug = 'dishes';

update public.categories
set description = 'سلك ووصلات ومستلزمات تركيب'
where slug = 'accessories';
