import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { installApiFetchPrefix } from './config/apiPrefix.js'

import "./styles/fonts.css";
import "antd/dist/reset.css";

installApiFetchPrefix();

ReactDOM.createRoot(document.getElementById('root')).render(<App />)
