import React, { useState, useEffect, useMemo } from 'react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area
} from 'recharts';
import { 
  Play, Settings, TrendingUp, TrendingDown, History, 
  AlertCircle, ChevronRight, Download, RefreshCw, BarChart3,
  LayoutDashboard, Code2
} from 'lucide-react';
import { format, subDays, startOfDay, endOfDay } from 'date-fns';
import { NIFTY_50_STOCKS } from './constants';
import { Candle, Trade, BacktestResult, StrategyParams } from './types';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [symbol, setSymbol] = useState(NIFTY_50_STOCKS[0].symbol);
  const [date, setDate] = useState(format(subDays(new Date(), 1), 'yyyy-MM-dd'));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  
  // Strategy Parameters
  const [maxLots, setMaxLots] = useState(5);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'trades' | 'strategy'>('dashboard');

  const fetchHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      // Ensure we are selecting a valid date
      const selectedDate = new Date(date);
      const p1 = startOfDay(selectedDate).toISOString();
      const p2 = endOfDay(selectedDate).toISOString();
      
      const response = await fetch(`/api/history?symbol=${encodeURIComponent(symbol)}&interval=1m&period1=${p1}&period2=${p2}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch data');
      }
      
      if (!data.quotes || data.quotes.length === 0) {
        throw new Error('No data found for this date. Note: 1-minute data is usually only available for the last 7 days, and markets are closed on weekends/holidays.');
      }

      const formattedCandles: Candle[] = data.quotes
        .filter((q: any) => q.high !== null && q.low !== null) // Filter out null quotes
        .map((q: any) => ({
          date: new Date(q.date),
          open: q.open,
          high: q.high,
          low: q.low,
          close: q.close,
          volume: q.volume
        }));

      if (formattedCandles.length === 0) {
        throw new Error('No valid price data found for this date.');
      }

      setCandles(formattedCandles);
      runBacktest(formattedCandles);
    } catch (err: any) {
      setError(err.message);
      setResult(null);
      setCandles([]);
    } finally {
      setLoading(false);
    }
  };

  const runBacktest = (data: Candle[]) => {
    if (data.length < 2) return;

    const trades: Trade[] = [];
    let position = 0; // current lots
    let refHigh = data[0].high;
    let refLow = data[0].low;
    let totalPnl = 0;
    const equityCurve: { time: Date; equity: number }[] = [{ time: data[0].date, equity: 0 }];

    // We start from the second candle
    for (let i = 1; i < data.length; i++) {
      const candle = data[i];
      const currentPrice = candle.open; // Assume we execute at open of the candle that broke the level

      // Check High Breakout
      if (candle.high > refHigh) {
        if (position < 0) {
          // Exit Short
          const exitPnl = (trades[trades.length - 1].price - currentPrice) * Math.abs(position);
          totalPnl += exitPnl;
          trades.push({
            id: Math.random().toString(36).substr(2, 9),
            type: 'BUY',
            price: currentPrice,
            time: candle.date,
            lots: Math.abs(position),
            reason: 'Exit Short (High Broken)'
          });
          position = 0;
        } else if (position < maxLots) {
          // Buy 1 Lot
          position += 1;
          trades.push({
            id: Math.random().toString(36).substr(2, 9),
            type: 'BUY',
            price: currentPrice,
            time: candle.date,
            lots: 1,
            reason: 'Buy (High Broken)'
          });
        }
        refHigh = candle.high;
        refLow = candle.low;
      } 
      // Check Low Breakout
      else if (candle.low < refLow) {
        if (position > 0) {
          // Exit Long
          const exitPnl = (currentPrice - trades[trades.length - 1].price) * position;
          totalPnl += exitPnl;
          trades.push({
            id: Math.random().toString(36).substr(2, 9),
            type: 'SELL',
            price: currentPrice,
            time: candle.date,
            lots: position,
            reason: 'Exit Long (Low Broken)'
          });
          position = 0;
        } else if (position > -maxLots) {
          // Sell 1 Lot
          position -= 1;
          trades.push({
            id: Math.random().toString(36).substr(2, 9),
            type: 'SELL',
            price: currentPrice,
            time: candle.date,
            lots: 1,
            reason: 'Sell (Low Broken)'
          });
        }
        refHigh = candle.high;
        refLow = candle.low;
      }

      // Update equity curve based on closed trades
      equityCurve.push({ time: candle.date, equity: totalPnl });
    }

    setResult({
      trades,
      pnl: totalPnl,
      equityCurve,
      finalLots: position
    });
  };

  useEffect(() => {
    fetchHistory();
  }, [symbol, date]);

  const stats = useMemo(() => {
    if (!result) return null;
    const winTrades = result.trades.filter((t, i) => {
      if (i === 0) return false;
      // This is a simplified win/loss calculation
      return false; // Complex to calculate per trade in this strategy
    });
    
    return {
      totalTrades: result.trades.length,
      pnl: result.pnl.toFixed(2),
      finalPosition: result.finalLots
    };
  }, [result]);

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white font-sans selection:bg-emerald-500/30">
      {/* Sidebar / Navigation */}
      <div className="fixed left-0 top-0 h-full w-64 border-r border-white/5 bg-[#0F0F0F] p-6 flex flex-col gap-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <TrendingUp className="text-black w-6 h-6" />
          </div>
          <h1 className="font-bold text-xl tracking-tight">QuantTrade</h1>
        </div>

        <nav className="flex flex-col gap-2">
          <button 
            onClick={() => setActiveTab('dashboard')}
            className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
              activeTab === 'dashboard' ? "bg-white/10 text-white" : "text-white/50 hover:text-white hover:bg-white/5"
            )}
          >
            <LayoutDashboard size={20} />
            <span className="font-medium">Dashboard</span>
          </button>
          <button 
            onClick={() => setActiveTab('trades')}
            className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
              activeTab === 'trades' ? "bg-white/10 text-white" : "text-white/50 hover:text-white hover:bg-white/5"
            )}
          >
            <History size={20} />
            <span className="font-medium">Trade Log</span>
          </button>
          <button 
            onClick={() => setActiveTab('strategy')}
            className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
              activeTab === 'strategy' ? "bg-white/10 text-white" : "text-white/50 hover:text-white hover:bg-white/5"
            )}
          >
            <Code2 size={20} />
            <span className="font-medium">Strategy Editor</span>
          </button>
        </nav>

        <div className="mt-auto pt-6 border-t border-white/5">
          <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/10">
            <p className="text-xs text-emerald-500/60 font-mono uppercase tracking-wider mb-1">Status</p>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
              <span className="text-sm font-medium">Live Data Connected</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="ml-64 p-8">
        {/* Header Controls */}
        <div className="flex items-center justify-between mb-8 bg-[#0F0F0F] p-4 rounded-2xl border border-white/5">
          <div className="flex items-center gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase tracking-widest text-white/40 font-bold">Select Asset</label>
              <select 
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="bg-transparent border-none text-lg font-bold focus:ring-0 cursor-pointer outline-none"
              >
                {NIFTY_50_STOCKS.map(s => (
                  <option key={s.symbol} value={s.symbol} className="bg-[#0F0F0F]">{s.name} ({s.symbol})</option>
                ))}
              </select>
            </div>
            <div className="w-px h-10 bg-white/10 mx-2" />
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase tracking-widest text-white/40 font-bold">Backtest Date</label>
              <input 
                type="date" 
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="bg-transparent border-none text-lg font-bold focus:ring-0 cursor-pointer outline-none [color-scheme:dark]"
              />
            </div>
          </div>

          <button 
            onClick={fetchHistory}
            disabled={loading}
            className="flex items-center gap-2 px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-black font-bold rounded-xl transition-all disabled:opacity-50"
          >
            {loading ? <RefreshCw className="animate-spin" size={20} /> : <Play size={20} fill="currentColor" />}
            Run Backtest
          </button>
        </div>

        {error && (
          <div className="mb-8 p-4 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-center gap-3 text-red-400">
            <AlertCircle size={20} />
            <p className="font-medium">{error}</p>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <div className="space-y-8">
            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-[#0F0F0F] p-6 rounded-2xl border border-white/5">
                <p className="text-white/40 text-sm font-medium mb-1">Total P&L</p>
                <h3 className={cn("text-3xl font-bold", parseFloat(stats?.pnl || '0') >= 0 ? "text-emerald-400" : "text-red-400")}>
                  ₹{stats?.pnl || '0.00'}
                </h3>
              </div>
              <div className="bg-[#0F0F0F] p-6 rounded-2xl border border-white/5">
                <p className="text-white/40 text-sm font-medium mb-1">Total Trades</p>
                <h3 className="text-3xl font-bold">{stats?.totalTrades || 0}</h3>
              </div>
              <div className="bg-[#0F0F0F] p-6 rounded-2xl border border-white/5">
                <p className="text-white/40 text-sm font-medium mb-1">Final Position</p>
                <h3 className="text-3xl font-bold">{stats?.finalPosition || 0} Lots</h3>
              </div>
            </div>

            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="bg-[#0F0F0F] p-6 rounded-2xl border border-white/5 h-[400px]">
                <div className="flex items-center justify-between mb-6">
                  <h4 className="font-bold text-lg">Equity Curve</h4>
                  <BarChart3 className="text-white/20" />
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={result?.equityCurve || []}>
                    <defs>
                      <linearGradient id="colorEquity" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                    <XAxis 
                      dataKey="time" 
                      hide 
                    />
                    <YAxis 
                      stroke="#ffffff20" 
                      fontSize={12} 
                      tickFormatter={(val) => `₹${val}`}
                    />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#1A1A1A', border: '1px solid #ffffff10', borderRadius: '12px' }}
                      labelStyle={{ color: '#ffffff40' }}
                      itemStyle={{ color: '#10b981' }}
                      formatter={(val: number) => [`₹${val.toFixed(2)}`, 'Equity']}
                    />
                    <Area 
                      type="monotone" 
                      dataKey="equity" 
                      stroke="#10b981" 
                      fillOpacity={1} 
                      fill="url(#colorEquity)" 
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="bg-[#0F0F0F] p-6 rounded-2xl border border-white/5 h-[400px]">
                <div className="flex items-center justify-between mb-6">
                  <h4 className="font-bold text-lg">Price Action</h4>
                  <TrendingUp className="text-white/20" />
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={candles}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                    <XAxis dataKey="date" hide />
                    <YAxis 
                      stroke="#ffffff20" 
                      fontSize={12} 
                      domain={['auto', 'auto']}
                    />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#1A1A1A', border: '1px solid #ffffff10', borderRadius: '12px' }}
                      labelStyle={{ color: '#ffffff40' }}
                      formatter={(val: number) => [`₹${val.toFixed(2)}`, 'Price']}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="close" 
                      stroke="#ffffff40" 
                      dot={false} 
                      strokeWidth={1}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'trades' && (
          <div className="bg-[#0F0F0F] rounded-2xl border border-white/5 overflow-hidden">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-white/5 bg-white/5">
                  <th className="p-4 text-xs font-bold uppercase tracking-widest text-white/40">Time</th>
                  <th className="p-4 text-xs font-bold uppercase tracking-widest text-white/40">Type</th>
                  <th className="p-4 text-xs font-bold uppercase tracking-widest text-white/40">Price</th>
                  <th className="p-4 text-xs font-bold uppercase tracking-widest text-white/40">Lots</th>
                  <th className="p-4 text-xs font-bold uppercase tracking-widest text-white/40">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {result?.trades.map((trade) => (
                  <tr key={trade.id} className="hover:bg-white/5 transition-colors">
                    <td className="p-4 font-mono text-sm text-white/60">
                      {format(new Date(trade.time), 'HH:mm:ss')}
                    </td>
                    <td className="p-4">
                      <span className={cn(
                        "px-2 py-1 rounded-md text-[10px] font-bold uppercase",
                        trade.type === 'BUY' ? "bg-emerald-500/10 text-emerald-500" : "bg-red-500/10 text-red-500"
                      )}>
                        {trade.type}
                      </span>
                    </td>
                    <td className="p-4 font-bold">₹{trade.price.toFixed(2)}</td>
                    <td className="p-4 font-mono">{trade.lots}</td>
                    <td className="p-4 text-sm text-white/40 italic">{trade.reason}</td>
                  </tr>
                ))}
                {(!result?.trades || result.trades.length === 0) && (
                  <tr>
                    <td colSpan={5} className="p-12 text-center text-white/20 font-medium">
                      No trades executed for this period.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'strategy' && (
          <div className="max-w-2xl space-y-8">
            <div className="bg-[#0F0F0F] p-8 rounded-3xl border border-white/5 space-y-6">
              <div className="flex items-center gap-4 mb-4">
                <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center">
                  <Settings className="text-white/40" />
                </div>
                <div>
                  <h4 className="text-xl font-bold">Strategy Configuration</h4>
                  <p className="text-white/40 text-sm">Modify your 1-minute breakout parameters</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex flex-col gap-2">
                  <label className="text-sm font-bold text-white/60">Maximum Lots</label>
                  <input 
                    type="number" 
                    value={maxLots}
                    onChange={(e) => setMaxLots(parseInt(e.target.value))}
                    className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  />
                  <p className="text-xs text-white/30">The maximum number of lots allowed in a single direction.</p>
                </div>

                <div className="p-4 bg-emerald-500/5 border border-emerald-500/10 rounded-2xl">
                  <h5 className="text-emerald-500 font-bold text-sm mb-2">Current Logic:</h5>
                  <ul className="text-xs text-white/60 space-y-2 list-disc pl-4">
                    <li>Note High/Low of initial 1-minute candle.</li>
                    <li>If High is broken: Buy 1 lot (Max {maxLots}).</li>
                    <li>If Low is broken: Sell 1 lot (Max {maxLots}).</li>
                    <li>If Long and Low is broken: Exit all positions.</li>
                    <li>If Short and High is broken: Exit all positions.</li>
                    <li>Reference levels update to the current candle's High/Low after every breakout.</li>
                  </ul>
                </div>
              </div>

              <button 
                onClick={() => {
                  setActiveTab('dashboard');
                  fetchHistory();
                }}
                className="w-full py-4 bg-white text-black font-bold rounded-2xl hover:bg-white/90 transition-all"
              >
                Save & Run Backtest
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
