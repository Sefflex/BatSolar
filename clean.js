const fs = require('fs');

function cleanFile(filePath) {
    let code = fs.readFileSync(filePath, 'utf8');
    
    // Remove block comments
    code = code.replace(/\/\*[\s\S]*?\*\//g, '');
    
    // Remove line comments safely: ignore slashes after ':', '"', "'"
    code = code.replace(/(?<![:"'])\s*\/\/.*$/gm, '');
    
    // Remove consecutive empty lines
    code = code.replace(/\n\s*\n\s*\n/g, '\n\n');
    
    fs.writeFileSync(filePath, code);
}

cleanFile('src/components/ThreeGlobeComponent.tsx');
cleanFile('src/app/page.tsx');
console.log('Cleaned securely');
