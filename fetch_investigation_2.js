const axios = require('axios');
const fs = require('fs');

async function getAnalysis() {
  const result = {
    currentKp: null,
    flareForecastExists: false,
    cmeData: [],
    flrData: []
  };

  try {
    const kpRes = await axios.get("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json");
    if (kpRes.data && kpRes.data.length > 1) {
      result.currentKp = kpRes.data[kpRes.data.length - 1]; // [time, kp]
    }
  } catch(e) {}

  const nasaApiKey = "CTmdlV8numR97GMDkzbVtmoUg76ielOiYjnneTxf";
  
  try {
    const cmeRes = await axios.get(`https://api.nasa.gov/DONKI/CME?startDate=2026-02-28&endDate=2026-03-28&api_key=${nasaApiKey}`);
    result.cmeData = cmeRes.data;
  } catch(e) {}

  try {
    const flrRes = await axios.get(`https://api.nasa.gov/DONKI/FLR?startDate=2026-02-28&endDate=2026-03-28&api_key=${nasaApiKey}`);
    result.flrData = flrRes.data;
  } catch(e) {}

  fs.writeFileSync('c:\\Projects\\batsoft\\analysis.json', JSON.stringify(result, null, 2));
}

getAnalysis();
