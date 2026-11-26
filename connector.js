// Libraries
const http_server = require( 'http' );

// Self-written libraries
const core = require( '//RBK-FS/Code/rbk_modules/rbk_core/core_index.js' );
const http = require( '//RBK-FS/Code/rbk_modules/rbk_http/http_index.js' );
const other = require( '//RBK-FS/Code/rbk_modules/rbk_other/other_index.js' );

const c = core.console.logger;
const os = core.os.main;
const fs = core.os.fs.file;
const windows = core.os.windows;
const tray = core.os.tray;
const time = core.time;

const Request = http.parser;
const netcodes = http.netcodes;
const f = http.fetch;

const Outlook = other.outlook;

// Connectorwide constants
const IPv4 = os.getIP( 'IPv4' ).data;
const IPv6 = os.getIP( 'IPv6' ).data;
const PORT = 2410;

const ipList = {
	local: `http://localhost:${ PORT }`,
	network: `http://${ IPv4 }:${ PORT }`,
	external: `http://undefined:${ PORT }`
	
};

const standardHeaders = { 
	'Access-Control-Allow-Credentials': 'true',
	'Access-Control-Allow-Origin': 'https://crm.rbkdesign.nl', 
	'Access-Control-Allow-Methods': 'OPTIONS, GET, POST, PUT, PATCH, DELETE, CONNECT', 
	'Access-Control-Allow-Headers': 'Content-Type, X-Session',
	'Access-Control-Allow-Private-Network': 'true'
};

const Cmds = { Outlook: Outlook };

// Connectorwide variables
let connectedAccount;

// Functions
async function requestHandler( Req, Res ) {
	const sendResponse = ( Response ) => {
		const tmpBody = typeof Response.body === 'string' && Response.body.length > 100 ? Response.body.slice( 0, 97 ) + '...' : Response.body;
		const headers = { ...standardHeaders, ...Response.headers };
		
		const logFunction = Response.status === 200 ? c.Log : c.Pop;
        logFunction( 'Sending response:', { status: Response.status, headers, body: tmpBody } );
		
		Res.writeHead( Response.status, headers );
		Res.end( Response.body );
		Req.destroy();
		
		c.Info( '========== ^ ===== End of request ===== ^ ==========' );
		
	};

	Req.body = '';
	Req.on( 'data', chunk => { Req.body += chunk } );
	
	Req.on( 'end', async () => { // When a request is fully received
		c.Info( '========== v ===== Incoming Request ===== v ==========' );
		
		const Args = Request.Parse( Req );
		c.Log( 'Arguments:', Args );
		
		c.Info( '========== v ===== Request handling ===== v ==========' );
		
		let Response;
		if ( Args.method === 'OPTIONS' ) {
			Response = { status: 200, mType: 'text/plain', body: Request.validMethods.join( ',' ) };
			
		} else {
			switch ( Args.type ) {
				case 'auth':
					const tryAuthRes = await f.Try( 'POST', '/connector', { auth: Args.body }, { server: 'auth' } );
					if ( tryAuthRes.status !== 200 ) {
						Response = { status: tryAuthRes.status, body: data };
						break;
						
					};
					
					connectedAccount = Args.body;
					
					Response = { status: 200, mType: 'application/json', body: tryAuthRes.data };
					break;
				
				case 'session':
					throw new Error( 'SESSION_NOT_IMPLEMENTED' );
					break;
				
				case 'cmd':
					const wrapper = Args.url.split( '/' )[ 1 ];
					const func = Args.url.split( '/' )[ 2 ];
					c.Log( `Running command: ${ wrapper }.${ func } with arguments: ${ Args.body }` )
					Response = await Cmds[ wrapper ][ func ]( Args.body );
					break;
				
				default:
					Response = netcodes.c500;
					break;
				
			};
			
		};
		
		// Parsing potential json in the body
		if ( Res.body !== null && typeof Res.body === 'object' && !Buffer.isBuffer( Res.body ) && !Array.isArray( Res.body ) ) { Res.body = JSON.stringify( Res.body ) };
		
		// Sending response
		c.Info( '========== ^ ===== End of handling ===== ^ ==========' );
		sendResponse( Response );
		
	} );
		
};

let consoleWindow;
async function main() {
	c.Clear();
	
	const getConsoleWindowRes = await windows.getConsoleWindow();
	if ( !getConsoleWindowRes.status ) { c.Notify( 'Unable to retrieve process window!' ) } else {
		consoleWindow = getConsoleWindowRes.data;
		consoleWindow.hide();
		
	};
	
	c.Pop( os.getActiveUser() );
	
	await setupTray();
		
	const Server = http_server.createServer( async ( req, res ) => { requestHandler( req, res ) } );
	Server.listen( PORT, () => { c.Log( 'Server running at:', ipList ) } );

};

main();

async function setupTray() {
	const rbkIcon = ( await fs._read( `${ __dirname }\\favicon.ico`, 'base64' ) ).data;
	const rbkTray = {
		icon: rbkIcon,
		title: "RBK Connector",
		tooltip: "Local connector application for the RBK portal",
		items: [
			{
				title: 'Connected account:',
				tooltip: 'Label for the connected account',
				type: 'label'
			},
			{
				title: 'None',
				tooltip: 'Connected account',
				type: 'info'
			},
			{
				title: "Say Hello",
				tooltip: "Click me.",
				type: 'button',
				enabled: true,
				func: () => { c.Log("Hello clicked"); }
			  
			},
			{
				title: "Show terminal",
				tooltip: "Show terminal window",
				type: 'checkbox',
				value: false,
				enabled: true,
				func: ( checked ) => { checked ? consoleWindow.restore() : consoleWindow.hide() }
			  
			},
			{
				title: "End process",
				tooltip: "Quit the connector process.",
				type: 'button',
				enabled: true,
				func: async () => { await tray.kill(); process.exit( 0 ); }
			  
			}
				
		]
	  
	};

	await tray.create( rbkTray );

};