//+------------------------------------------------------------------+
//| PropLedgerBridge.mq5 - sends M1 bars of the chart symbol to the   |
//| Prop Ledger Cloudflare worker (Live-Trend page).                  |
//| Setup: Tools > Options > Expert Advisors > "Allow WebRequest for  |
//| listed URL" > add the ProxyUrl below. Attach to e.g. NAS100 chart.|
//+------------------------------------------------------------------+
#property copyright "Prop Ledger"
#property version   "1.00"
#property strict

input string ProxyUrl     = "{{PROXY_URL}}";  // Cloudflare worker URL
input string Channel      = "{{CHANNEL}}";    // channel id from Prop Ledger
input int    PushSeconds  = 3;                // push interval
input int    HistoryBars  = 1500;             // M1 bars sent on full sync

long   g_lastTickMsc = 0;
int    g_counter     = 0;
bool   g_needFull    = true;

int OnInit()
{
   if(StringLen(Channel) < 16 || StringFind(ProxyUrl, "https://") != 0)
   {
      Alert("PropLedgerBridge: ProxyUrl/Channel fehlen - EA aus Prop Ledger neu herunterladen.");
      return(INIT_PARAMETERS_INCORRECT);
   }
   EventSetTimer(MathMax(1, PushSeconds));
   g_needFull = true;
   Push();
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   EventKillTimer();
   Comment("");
}

void OnTimer()
{
   Push();
}

string Num(double v)
{
   return DoubleToString(v, _Digits);
}

void Push()
{
   MqlTick tk;
   if(!SymbolInfoTick(_Symbol, tk))
      return;
   g_counter++;
   // nothing new: send only a heartbeat about once a minute
   bool fresh = (tk.time_msc != g_lastTickMsc);
   if(!fresh && !g_needFull && (g_counter % 20) != 0)
      return;
   bool full = g_needFull || (g_counter % 200) == 0;   // full resync ~every 10 min

   int want = full ? HistoryBars : 5;
   MqlRates r[];
   ArraySetAsSeries(r, false);
   int got = CopyRates(_Symbol, PERIOD_M1, 0, want, r);
   if(got <= 0)
      return;

   // broker server time -> UTC (rounded to 15 min)
   long off = (long)(TimeTradeServer() - TimeGMT());
   off = (long)MathRound(off / 900.0) * 900;

   string s = "{\"symbol\":\"" + _Symbol + "\",\"digits\":" + IntegerToString(_Digits)
            + ",\"full\":" + (full ? "true" : "false")
            + ",\"bid\":" + Num(tk.bid) + ",\"ask\":" + Num(tk.ask)
            + ",\"ts\":" + IntegerToString(tk.time_msc - off * 1000)
            + ",\"bars\":[";
   for(int i = 0; i < got; i++)
   {
      if(i > 0) s += ",";
      s += "[" + IntegerToString(((long)r[i].time - off) * 1000) + "," + Num(r[i].open) + "," + Num(r[i].high) + ","
         + Num(r[i].low) + "," + Num(r[i].close) + "," + IntegerToString(r[i].tick_volume) + "]";
   }
   s += "]}";

   char data[];
   int len = StringToCharArray(s, data, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(data, len - 1);   // drop terminating zero
   char res[];
   string resHeaders;
   string url = ProxyUrl;
   if(StringSubstr(url, StringLen(url) - 1) == "/")
      url = StringSubstr(url, 0, StringLen(url) - 1);
   ResetLastError();
   int code = WebRequest("POST", url + "/mt5?ch=" + Channel, "Content-Type: application/json\r\n", 5000, data, res, resHeaders);
   if(code == -1)
   {
      int err = GetLastError();
      Comment("PropLedgerBridge: WebRequest-Fehler ", err, err == 4014 ? " - URL unter Extras > Optionen > Expert Advisors freigeben: " + url : "");
      g_needFull = true;
      return;
   }
   if(code != 200)
   {
      Comment("PropLedgerBridge: HTTP ", code, " ", CharArrayToString(res, 0, WHOLE_ARRAY, CP_UTF8));
      g_needFull = true;
      return;
   }
   g_lastTickMsc = tk.time_msc;
   g_needFull = false;
   Comment("PropLedgerBridge: ", _Symbol, " -> Prop Ledger OK  ", TimeToString(TimeLocal(), TIME_SECONDS), full ? "  (Voll-Sync)" : "");
}
