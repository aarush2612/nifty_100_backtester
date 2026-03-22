import express from "express";
import { createServer as createViteServer } from "vite";
import YahooFinance from 'yahoo-finance2';
import path from 'path';

const yahooFinance = new (YahooFinance as any)();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API to fetch historical data
  app.get("/api/history", async (req, res) => {
    const { symbol, interval, period1, period2 } = req.query;
    
    if (!symbol) {
      return res.status(400).json({ error: "Symbol is required" });
    }

    console.log(`Fetching history for ${symbol}: ${period1} to ${period2} (${interval})`);

    try {
      // yahoo-finance2 chart method accepts Date objects or timestamps
      const queryOptions = {
        period1: new Date(period1 as string),
        period2: new Date(period2 as string),
        interval: (interval as any) || '1m',
      };

      const result = await yahooFinance.chart(symbol as string, queryOptions) as any;
      
      if (!result || !result.quotes || result.quotes.length === 0) {
        console.warn(`No data returned for ${symbol}`);
      }

      res.json(result);
    } catch (error: any) {
      console.error("Yahoo Finance Error:", error);
      // Provide more specific error messages if possible
      const message = error.message || "Unknown Yahoo Finance error";
      res.status(500).json({ error: message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(process.cwd(), "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(process.cwd(), "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
