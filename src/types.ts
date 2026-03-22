export interface Candle {
  date: Date;
  high: number;
  low: number;
  open: number;
  close: number;
  volume: number;
}

export interface Trade {
  id: string;
  type: 'BUY' | 'SELL';
  price: number;
  time: Date;
  lots: number;
  reason: string;
}

export interface BacktestResult {
  trades: Trade[];
  pnl: number;
  equityCurve: { time: Date; equity: number }[];
  finalLots: number;
}

export interface StrategyParams {
  maxLots: number;
  symbol: string;
  interval: string;
}
