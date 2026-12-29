UPDATE game_deals SET image_blob_key = NULL, image_url = '' WHERE image_blob_key IS NOT NULL OR image_url <> '';
