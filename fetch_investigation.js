const axios = require('axios');

async function analyze() {
  console.log("=== SPACE WEATHER DATA FETCH ===");
  try {
    const kpRes = await axios.get("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json");
    const kpData = kpRes.data;
    const latestKp = kpData[kpData.length - 1];
    console.log(`[NOAA] Latest Kp Index: ${latestKp[1]} (Time: ${latestKp[0]})`);
  } catch(e) { console.error("Kp Error:", e.message); }

  try {
    const scaleRes = await axios.get("https://services.swpc.noaa.gov/products/noaa-scales-forecast.json");
    console.log(`[NOAA] Flare Forecast:`, JSON.stringify(scaleRes.data, null, 2));
  } catch(e) { console.error("Forecast Error:", e.message); }

  const nasaApiKey = "CTmdlV8numR97GMDkzbVtmoUg76ielOiYjnneTxf";
  try {
    const cmeRes = await axios.get(`https://api.nasa.gov/DONKI/CME?startDate=2026-02-28&endDate=2026-03-28&api_key=${nasaApiKey}`);
    const cmeData = cmeRes.data;
    let earthDirected = cmeData.filter(item => {
      let isDirected = false;
      if (item.cmeAnalyses) {
        item.cmeAnalyses.forEach(analysis => {
          if (analysis.isEarthDirected) isDirected = true;
        });
      }
      return isDirected;
    });
    console.log(`[NASA CME] Earth-directed CMEs: ${earthDirected.length}. Latest:`, earthDirected.length > 0 ? JSON.stringify(earthDirected[earthDirected.length - 1]) : "None");
    console.log(`[NASA CME] Latest ANY CME:`, cmeData.length > 0 ? JSON.stringify(cmeData[cmeData.length - 1]) : "None");
  } catch(e) { console.error("CME Error:", e.message); }

  try {
    const flrRes = await axios.get(`https://api.nasa.gov/DONKI/FLR?startDate=2026-02-28&endDate=2026-03-28&api_key=${nasaApiKey}`);
    const flrData = flrRes.data;
    console.log(`[NASA FLR] Solar Flares: ${flrData.length}. Latest FLR:`, flrData.length > 0 ? JSON.stringify(flrData[flrData.length - 1]) : "None");
  } catch(e) { console.error("FLR Error:", e.message); }

}

analyze();
