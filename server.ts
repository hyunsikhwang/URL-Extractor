import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import axios from "axios";
import * as cheerio from "cheerio";
import https from "https";
import cors from "cors";

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

// SSL warnings suppression (equivalent to verify=False)
const httpsAgent = new https.Agent({
  rejectUnauthorized: false,
});

async function getLifeInsuranceUrls(type: string = "settlement") {
  const targetUrl = "https://pub.insure.or.kr/mngtDis/mngtDis/list.do";
  const baseUrl = "https://pub.insure.or.kr";
  
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
    "Referer": targetUrl
  };

  try {
    const response = await axios.get(targetUrl, {
      headers,
      httpsAgent,
      timeout: 15000
    });
    
    const $ = cheerio.load(response.data);
    const table = $('.summary_table');
    if (!table.length) return [];

    let targetColIndex = 4; // Default is cells[4] ("결산")
    let categoryName = "결산";

    if (type === "quarter") {
      // Find the latest quarter with valid links across the table:
      // 3분기 is index 3, 2분기 is index 2, 1분기 is index 1
      let hasCol3 = false;
      let hasCol2 = false;
      let hasCol1 = false;

      table.find('tr').each((_, row) => {
        const cells = $(row).find('td');
        if (cells.length >= 5) {
          if ($(cells[3]).find('a').attr('onclick')?.includes('fn_fileDown')) hasCol3 = true;
          if ($(cells[2]).find('a').attr('onclick')?.includes('fn_fileDown')) hasCol2 = true;
          if ($(cells[1]).find('a').attr('onclick')?.includes('fn_fileDown')) hasCol1 = true;
        }
      });

      if (hasCol3) {
        targetColIndex = 3;
        categoryName = "3분기";
      } else if (hasCol2) {
        targetColIndex = 2;
        categoryName = "2분기";
      } else {
        targetColIndex = 1;
        categoryName = "1분기";
      }
    }

    const extractedData: any[] = [];
    table.find('tr').each((_, row) => {
      const cells = $(row).find('td');
      if (cells.length >= 5) {
        const companyName = $(cells[0]).text().trim();
        const targetCell = $(cells[targetColIndex]);
        const linkTag = targetCell.find('a');
        
        const onclickVal = linkTag.attr('onclick');
        if (onclickVal) {
          const match = onclickVal.match(/fn_fileDown\('(\d+)','(\d+)'\)/);
          if (match) {
            const fileNo = match[1];
            const seq = match[2];
            const requestUrl = `${baseUrl}/FileDown.do?fileNo=${fileNo}&seq=${seq}`;
            
            extractedData.push({
              Association: "Life",
              Category: categoryName,
              Company: companyName,
              URL: requestUrl
            });
          }
        }
      }
    });
    return extractedData;
  } catch (e) {
    console.error(`Life Insurance error: ${e}`);
    return [];
  }
}

async function getGeneralInsuranceUrls(type: string = "settlement", year: string = "2026", quarter: string = "01") {
  const targetUrl = type === "quarter"
    ? `https://kpub.knia.or.kr/managementDisc/temp/tempDisclosure.do?BASE_YEAR=${year}&BASE_QT=${quarter}`
    : "https://kpub.knia.or.kr/managementDisc/regularly/regularlyDisclosure.do";
  const baseUrl = "https://kpub.knia.or.kr";
  
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
    "Referer": targetUrl,
    "Origin": baseUrl,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
    "Content-Type": "application/x-www-form-urlencoded"
  };

  const tabs: Record<string, string> = {
    "1": "정회원사",
    "2": "준회원사",
    "3": "비회원사"
  };

  const allGeneralData: any[] = [];

  for (const [tabType, tabName] of Object.entries(tabs)) {
    try {
      const postData = type === "quarter"
        ? `tabType=${tabType}&BASE_YEAR=${year}&BASE_QT=${quarter}`
        : `tabType=${tabType}`;

      const response = await axios.post(targetUrl, postData, {
        headers,
        httpsAgent,
        timeout: 15000
      });
      
      const $ = cheerio.load(response.data);
      let table;
      if (type === "quarter") {
        const tableIndex = parseInt(tabType, 10);
        table = $('table').eq(tableIndex);
      } else {
        table = $('table').first();
      }
      
      if (!table || !table.length) continue;

      const tbody = table.find('tbody');
      const rows = tbody.length ? tbody.find('tr') : table.find('tr').slice(1);

      rows.each((_, row) => {
        const nameCell = $(row).find('th').length ? $(row).find('th') : $(row).find('td').first();
        if (!nameCell.length) return;
        
        const companyName = nameCell.text().trim();
        if (companyName === "회원사") return;
        
        const yearCells = $(row).find('td');
        if (yearCells.length > 0) {
          let firstYearCell;
          if (nameCell.prop('tagName').toLowerCase() === 'td') {
            firstYearCell = yearCells.eq(1);
          } else {
            firstYearCell = yearCells.eq(0);
          }
          
          if (firstYearCell.length) {
            const linkTag = firstYearCell.find('a');
            const href = linkTag.attr('href');
            if (href && !href.startsWith('javascript:')) {
              const fullUrl = href.startsWith('/') ? baseUrl + href : href;
              allGeneralData.push({
                Association: "General",
                Category: type === "quarter" ? `분/반기 [${year}년 ${quarter}분기] (${tabName})` : `결산 (${tabName})`,
                Company: companyName,
                URL: fullUrl
              });
            }
          }
        }
      });
    } catch (e) {
      console.error(`General Insurance error (${tabName}): ${e}`);
    }
  }

  return allGeneralData;
}

app.get("/api/scrape", async (req, res) => {
  const type = (req.query.type as string) || "settlement";
  const year = (req.query.year as string) || "2026";
  const quarter = (req.query.quarter as string) || "01";
  try {
    const [lifeResults, generalResults] = await Promise.all([
      getLifeInsuranceUrls(type),
      getGeneralInsuranceUrls(type, year, quarter)
    ]);
    res.json([...lifeResults, ...generalResults]);
  } catch (error) {
    res.status(500).json({ error: "Failed to scrape data" });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
