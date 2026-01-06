import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import ExcelJS from 'exceljs';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
    try {
        const userId = await getCurrentUserId();
        if (!userId) {
            return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
        }

        const formData = await req.formData();
        const file = formData.get('file') as File;

        if (!file) {
            return NextResponse.json({ ok: false, error: 'No file uploaded' }, { status: 400 });
        }

        // Load workbook
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const workbook = new ExcelJS.Workbook();

        // FIX: Cast buffer to any to avoid TypeScript mismatch between node buffer types
        await workbook.xlsx.load(buffer as any);

        const worksheet = workbook.getWorksheet(1); // Get first sheet
        if (!worksheet) {
            return NextResponse.json({ ok: false, error: 'Excel file is empty' }, { status: 400 });
        }

        const tradesToCreate: any[] = [];
        const errors: string[] = [];

        // Iterate rows (skip header row 1)
        worksheet.eachRow((row, rowNumber) => {
            if (rowNumber === 1) return; // Skip header

            // Column mapping (Assumes specific order based on your prompt: Ticker, Date, Broker, Price, Lots)
            // ExcelJS columns are 1-indexed
            // Col 1: Ticker
            // Col 2: Buy Date
            // Col 3: Broker
            // Col 4: Buy Price
            // Col 5: Lots

            const tickerVal = row.getCell(1).value;
            const dateVal = row.getCell(2).value;
            const brokerVal = row.getCell(3).value;
            const priceVal = row.getCell(4).value;
            const lotsVal = row.getCell(5).value;

            // Basic cleanup
            const ticker = tickerVal ? String(tickerVal).toUpperCase().trim() : null;

            // Date handling (Excel dates can be objects or strings)
            let datetime: Date | null = null;
            if (dateVal instanceof Date) {
                datetime = dateVal;
            } else if (typeof dateVal === 'string') {
                datetime = new Date(dateVal);
            }

            const broker = brokerVal ? String(brokerVal).trim() : null;

            // Ensure numbers
            const price = Number(priceVal);
            const lots = Number(lotsVal);

            if (!ticker || !datetime || isNaN(datetime.getTime()) || isNaN(price) || isNaN(lots)) {
                errors.push(`Row ${rowNumber}: Invalid data (Check Ticker, Date, Price, or Lots)`);
                return;
            }

            // CONVERSION: 1 Lot = 100 Shares
            const quantityShares = lots * 100;

            tradesToCreate.push({
                userId,
                ticker,
                side: 'BUY', // Assuming these are inventory buys
                quantity: quantityShares,
                price: price,
                datetime: datetime,
                broker: broker,
                notes: 'Imported from Excel',
                fees: 0, // Default to 0 if not provided
            });
        });

        if (errors.length > 0) {
            return NextResponse.json({ ok: false, error: `Validation errors:\n${errors.slice(0, 5).join('\n')}` }, { status: 400 });
        }

        if (tradesToCreate.length === 0) {
            return NextResponse.json({ ok: false, error: 'No valid trades found in file' }, { status: 400 });
        }

        // Bulk insert
        await prisma.trade.createMany({
            data: tradesToCreate,
        });

        return NextResponse.json({ ok: true, count: tradesToCreate.length });

    } catch (error: any) {
        console.error('Import error:', error);
        return NextResponse.json({ ok: false, error: error.message || 'Import failed' }, { status: 500 });
    }
}