-- D1 兜底存储：未开通 R2 时将上传文件以 Base64 写入 files.data。
ALTER TABLE files ADD COLUMN data TEXT;
