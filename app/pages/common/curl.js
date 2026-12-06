import { message } from "antd";
import axios from "axios";

/**
 * 前端封装的 curl 方法
 * @params options 请求参数
 */
const curl = ({
  url, // 请求地址
  method = "post", // 请求方法
  headers = {}, // 请求头
  query = {}, // url query
  data = {}, // post body
  responseType = "json", // response data type
  timeout = 60000, // timeout
  errorMessage = "网络异常",
}) => {
  if (url.indexOf("/api/proj/") > -1 && window.projKey) {
    headers.proj_key = window.projKey;
  }

  // 构造请求参数 (把参数转换为 axios 参数)
  const ajaxStting = {
    url,
    method,
    params: query,
    data,
    responseType,
    timeout,
    headers,
  };

  return axios
    .request(ajaxStting)
    .then((response) => {
      const resData = response.data || {};

      // 后端API返回格式
      const { success } = resData;

      // 失败
      if (!success) {
        const { message: msg, code } = resData;
        if (code === 442) {
          message.error("请求参数异常");
        } else if (code === 445) {
          message.error("请求不合法");
        } else if (code === 446) {
          message.error("缺少项目必要参数");
        } else if (code === 50000) {
          message.error(msg);
        } else {
          message.error(errorMessage);
        }

        console.error(msg);

        return Promise.resolve({ success, code, message: msg });
      }

      // 成功
      const { data, metadata } = resData;
      return Promise.resolve({ success, data, metadata });
    })
    .catch((error) => {
      const { message: msg, response } = error;

      if (response && response.status === 401) {
        message.error("登陆失效，请重新登陆");
        setTimeout(() => {
          window.location.href = "/login";
        }, 2000);
        return Promise.resolve({
          success: false,
          code: 401,
          message: "登陆失效，请重新登陆",
        });
      }

      if (msg && msg.match(/timeout/)) {
        return Promise.resolve({
          message: "Request Timeout",
          code: 504,
        });
      }
      message.error(msg);
      return Promise.resolve(error);
    });
};

export default curl;
