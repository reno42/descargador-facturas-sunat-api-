const express = require('express');
const puppeteer = require('puppeteer');
const archiver = require('archiver');
const fs = require('fs');
const path = require('path');
const os = require('os');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;

app.post('/download', async (req, res) => {
    const { ruc, username, password, year, month } = req.body;

    if (!ruc || !username || !password || !year || !month) {
        return res.status(400).send({ error: 'Missing required fields: ruc, username, password, year, month' });
    }

    let browser;
    try {
        // Create a temporary directory to store the downloaded files
        const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'sunat-invoices-'));
        console.log(`Using temporary directory: ${tempDir}`);

        browser = await puppeteer.launch({
            headless: false, // Set to true for production
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });
        const page = await browser.newPage();
        
        // Configure download behavior
        const client = await page.target().createCDPSession();
        await client.send('Page.setDownloadBehavior', {
            behavior: 'allow',
            downloadPath: tempDir,
        });

        console.log('Navigating to SUNAT SOL login page...');
        await page.goto('https://e-menu.sunat.gob.pe/', { waitUntil: 'networkidle2' });

        // The login form is inside an iframe
        console.log('Waiting for the login iframe...');
        await page.waitForSelector('iframe[src*="https://www.sunat.gob.pe/ol-ti-itmenu/MenuInternet.htm"]');
        const frameHandle = await page.$('iframe[src*="https://www.sunat.gob.pe/ol-ti-itmenu/MenuInternet.htm"]');
        const frame = await frameHandle.contentFrame();

        // And inside that iframe, there's another level of navigation that leads to the actual login form
        console.log('Navigating within iframe to login section...');
        const loginLink = await frame.waitForSelector('a[href*="/cl-ti-itconsbusol/fe-ti-itconsbusol"]');
        await loginLink.click();
        
        // Wait for the new page with the actual login form to load
        await page.waitForNavigation({ waitUntil: 'networkidle2' });
        console.log('Login page loaded. Entering credentials...');
        
        // Fill in the login form
        await page.waitForSelector('#txtRuc', { visible: true });
        await page.type('#txtRuc', ruc);
        await page.type('#txtUsuario', username);
        await page.type('#txtContrasena', password);

        console.log('Submitting login form...');
        await Promise.all([
            page.click('#btnAceptar'),
            page.waitForNavigation({ waitUntil: 'networkidle2' })
        ]);
        console.log('Login successful.');

        // Navigate to the electronic invoices section
        console.log('Navigating to Comprobantes de Pago Electrónicos...');
        await page.waitForSelector('a[href*="https://www.sunat.gob.pe/ol-ti-itcpe/MenuCPE.htm"]', { visible: true });
        await page.click('a[href*="https://www.sunat.gob.pe/ol-ti-itcpe/MenuCpe.htm"]');
        
        // The content is again in an iframe
        await page.waitForSelector('iframe[name="leftFrame"]');
        const leftFrameHandle = await page.$('iframe[name="leftFrame"]');
        const leftFrame = await leftFrameHandle.contentFrame();

        console.log('Navigating to Consultar Emisión y Recepción...');
        // This might need adjustments based on the exact link text or href
        const consultLink = await leftFrame.waitForSelector('a[href*="/ol-ti-itconsvalicpe/ConsValiCpe.htm"]', { visible: true });
        await consultLink.click();

        // More navigation inside frames
        await page.waitForSelector('iframe[name="mainFrame"]');
        const mainFrameHandle = await page.$('iframe[name="mainFrame"]');
        const mainFrame = await mainFrameHandle.contentFrame();

        console.log('Selecting "Facturas Electrónicas"...');
        const invoiceLink = await mainFrame.waitForSelector('a[href*="javascript:buscar()"]', { visible: true }); // This is a guess, might need refinement
        await invoiceLink.click();

        // Wait for search form to appear
        console.log('Filling out the search form...');
        await mainFrame.waitForSelector('#cmb_periodo_mes', { visible: true });
        
        // Select year and month
        const paddedMonth = month.toString().padStart(2, '0');
        await mainFrame.select('#cmb_periodo_anio', year.toString());
        await mainFrame.select('#cmb_periodo_mes', paddedMonth);

        console.log(`Searching for invoices for ${year}-${paddedMonth}...`);
        await Promise.all([
            mainFrame.click('input[name="btnConsultar"]'), // Adjust selector if needed
            mainFrame.waitForNavigation({ waitUntil: 'networkidle2' })
        ]);
        console.log('Search complete. Downloading invoices...');
        
        // Loop through the results and download files
        const invoiceRows = await mainFrame.$$('table.form-table > tbody > tr'); // Adjust selector
        for (let i = 1; i < invoiceRows.length; i++) { // Skip header row
            const row = invoiceRows[i];
            const cells = await row.$$('td');
            if (cells.length > 5) { // Assuming there are at least 6 columns
                // Click the XML download button
                const xmlButton = await cells[5].$('a'); // Adjust selector
                if (xmlButton) await xmlButton.click();
                
                // Click the PDF download button
                const pdfButton = await cells[6].$('a'); // Adjust selector
                if (pdfButton) await pdfButton.click();

                // Add a small delay to ensure download starts
                await new Promise(resolve => setTimeout(resolve, 1000)); 
            }
        }
        
        console.log('All available invoices have been queued for download.');

        // Wait a bit for downloads to finish. A more robust solution would check file existence.
        await new Promise(resolve => setTimeout(resolve, 5000));

        await browser.close();
        browser = null;

        // Zip the files
        const zipFileName = `sunat-invoices-${year}-${month}.zip`;
        const output = fs.createWriteStream(zipFileName);
        const archive = archiver('zip', { zlib: { level: 9 } });

        res.attachment(zipFileName);
        archive.pipe(res);
        
        archive.directory(tempDir, false);
        
        await archive.finalize();
        
        // Clean up temporary files
        fs.rm(tempDir, { recursive: true, force: true }, () => console.log(`Cleaned up ${tempDir}`));
        fs.rm(zipFileName, { force: true }, () => console.log(`Cleaned up ${zipFileName}`));


    } catch (error) {
        console.error('An error occurred during the automation process:', error);
        if (browser) {
            await browser.close();
        }
        res.status(500).send({ error: 'Failed to download invoices.', details: error.message });
    }
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});

