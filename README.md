# SUNAT Invoice Downloader API

This project provides a simple Node.js API to automate the process of downloading XML and PDF invoices from the Peruvian SUNAT SOL portal.

## Features

-   Downloads all electronic invoices (XML and PDF) for a specific month and year.
-   Packages all downloaded files into a single `.zip` archive.
-   Exposes a single POST endpoint for easy integration.

## Prerequisites

-   [Node.js](https://nodejs.org/) (v14 or later)
-   [npm](https://www.npmjs.com/)

## Setup

1.  **Clone the repository or download the source code.**

2.  **Navigate to the project directory:**
    ```bash
    cd sunat-invoice-downloader
    ```

3.  **Install the dependencies:**
    ```bash
    npm install
    ```
    This will download `express`, `puppeteer`, and `archiver`. The first time you run this, Puppeteer will also download a recent version of Chromium (~170MB).

## Running the Server

To start the API server, run the following command in the project directory:

```bash
node index.js
```

The server will start and listen on port 3000 by default. You will see the message: `Server is running on http://localhost:3000`

## API Usage

The API has a single endpoint: `POST /download`.

### Endpoint

`POST /download`

### Request Body

The request body must be a JSON object containing the user's SUNAT SOL credentials and the desired period.

-   `ruc` (string): The 11-digit RUC number.
-   `username` (string): The SOL username.
-   `password` (string): The SOL password.
-   `year` (number): The year to download invoices from (e.g., 2024).
-   `month` (number): The month to download invoices from (1-12).

### Example Request using `curl`

You can use a tool like `curl` to test the endpoint from your terminal.

```bash
curl -X POST http://localhost:3000/download \
-H "Content-Type: application/json" \
-d '{
    "ruc": "YOUR_RUC",
    "username": "YOUR_USERNAME",
    "password": "YOUR_PASSWORD",
    "year": 2024,
    "month": 3
}' \
--output sunat-invoices.zip
```

Replace `YOUR_RUC`, `YOUR_USERNAME`, and `YOUR_PASSWORD` with your actual credentials.

### Response

-   **Success (200 OK):** The server will respond with a `.zip` file stream containing all the downloaded invoices. The `curl` command above will save this file as `sunat-invoices.zip` in your current directory.
-   **Bad Request (400):** If any of the required fields are missing in the request body.
-   **Internal Server Error (500):** If an error occurs during the browser automation process (e.g., incorrect credentials, changes in the SUNAT portal, network issues). The response body will contain an error message.

## Important Notes

-   **Headless Mode:** By default, the Puppeteer browser runs in `headless: false` mode, meaning you will see the browser window open and perform the actions. For production or unattended use, you should change this to `headless: true` in `index.js`.
-   **SUNAT Portal Changes:** Web scraping is fragile. The SUNAT portal can change its layout, selectors, or login process at any time, which would break the automation. The selectors used in `index.js` may need to be updated periodically.
-   **Security:** This API handles sensitive credentials. Ensure it is run in a secure environment. The credentials are only used for the duration of the request and are not stored.
