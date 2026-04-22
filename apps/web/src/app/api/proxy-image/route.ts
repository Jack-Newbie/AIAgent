import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';

const BACKEND_HOST = process.env.BACKEND_HOST || '127.0.0.1';
const BACKEND_PORT = process.env.BACKEND_PORT || '4000';
const BACKEND_UPLOAD_DIR = process.env.BACKEND_UPLOAD_DIR || 'd:/AIAgent/packages/api/uploads';

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const imageUrl = searchParams.get('url');

        if (!imageUrl) {
            return NextResponse.json(
                { error: 'Missing image URL' },
                { status: 400 }
            );
        }

        let localFilePath: string;

        if (imageUrl.startsWith('/uploads/')) {
            const relativePath = imageUrl.replace(/^\/uploads\//, '');
            localFilePath = path.join(BACKEND_UPLOAD_DIR, 'uploads', relativePath);
        } else if (imageUrl.includes('dify.ai')) {
            const targetUrl = imageUrl;
            const response = await fetch(targetUrl, {
                headers: {
                    'Accept': 'image/*',
                },
            });

            if (!response.ok) {
                return NextResponse.json(
                    { error: 'Failed to fetch image' },
                    { status: response.status }
                );
            }

            const imageBuffer = await response.arrayBuffer();
            const contentType = response.headers.get('content-type') || 'image/png';

            return new NextResponse(imageBuffer, {
                status: 200,
                headers: {
                    'Content-Type': contentType,
                    'Cache-Control': 'public, max-age=3600',
                    'Access-Control-Allow-Origin': '*',
                },
            });
        } else {
            return NextResponse.json(
                { error: 'Invalid image URL' },
                { status: 400 }
            );
        }

        const normalizedPath = path.normalize(localFilePath).replace(/\\/g, '/');

        if (!fs.existsSync(normalizedPath)) {
            return NextResponse.json(
                { error: 'Image not found' },
                { status: 404 }
            );
        }

        const imageBuffer = fs.readFileSync(normalizedPath);
        const ext = path.extname(normalizedPath).toLowerCase();
        const contentTypeMap: Record<string, string> = {
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.png': 'image/png',
            '.gif': 'image/gif',
            '.webp': 'image/webp',
        };
        const contentType = contentTypeMap[ext] || 'image/png';

        return new NextResponse(imageBuffer, {
            status: 200,
            headers: {
                'Content-Type': contentType,
                'Cache-Control': 'no-cache',
                'Access-Control-Allow-Origin': '*',
            },
        });
    } catch (error) {
        console.error('Proxy image error:', error);
        return NextResponse.json(
            { error: 'Internal Server Error' },
            { status: 500 }
        );
    }
}
