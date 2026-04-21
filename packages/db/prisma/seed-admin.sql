-- 创建超级管理员账号
-- 邮箱: admin@example.com
-- 密码: admin123 (已使用 bcrypt 加密，rounds=12)

INSERT INTO "Admin" (id, email, password, role, "createdAt")
VALUES (
    gen_random_uuid(),
    'admin@example.com',
    '$2a$12$vF69T6HsbUMU8PdyJ7eja.IbmVcShj9NuPN5xnVYPdny9R1yvWWji',
    'SUPER_ADMIN',
    NOW()
)
ON CONFLICT (email) DO NOTHING;
