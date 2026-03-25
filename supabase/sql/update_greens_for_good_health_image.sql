-- One-off data fix for existing environments
-- Updates Greens for Good Health to a reliable healthcare-themed image URL.

update public.charities
set image_url = 'https://images.unsplash.com/photo-1584515933487-779824d29309',
    updated_at = now()
where slug = 'greens-for-good-health';
